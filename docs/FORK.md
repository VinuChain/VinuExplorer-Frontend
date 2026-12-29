# VinuExplorer Frontend — Fork Guide

This repository is a VinuChain fork of [`blockscout/frontend`](https://github.com/blockscout/frontend).
This document covers the fork delta, the deployment pipeline, where runtime
configuration lives, and how to roll back. It is the operational runbook for the
explorer frontend; assume the original maintainer is unreachable and you must
deploy or recover using only this repository.

## 1. Fork ancestry

| | |
| --- | --- |
| Upstream remote | `https://github.com/blockscout/frontend.git` |
| Origin | `VinuChain/VinuExplorer-Frontend` |
| Merge-base with upstream | `fba6438be` (2025-12-13) — 33 commits before upstream `v2.6.0`; nearest tag `v2.5.0-alpha` |
| Default branch | `main` (production source) |
| Delta inventory | `scripts/fork-delta.sh` — diff vs the base, fork commits ahead, upstream commits behind, the pinned licence ceiling (`v2.7.1`) and, separately, the latest upstream release tag; warns if `main` no longer merges from the recorded base, and stops if the ceiling tag is missing or moved |
| Licence | GPL-3.0; import nothing from upstream past `v2.7.1` — see §9 |

`package.json` still carries the upstream identity (`name: blockscout-frontend`,
`version: 1.0.0`) — this is intentional, the fork tracks upstream packaging.

## 2. Networks

| Network | Chain ID | RPC | Explorer |
| --- | --- | --- | --- |
| Mainnet | **207** | `rpc.vinuchain.org` | `mainnet.vinuexplorer.org` (`vinuexplorer.org` 301s here) |
| Testnet | **206** | `testnet-rpc.vinuchain.org` | `testnet.vinuexplorer.org` |

There is **no VinuChain env preset committed in `configs/envs/`**. Production
runtime configuration (chain config, API hosts, feature flags, secrets) is
supplied at container-run time and lives in the **`VinuChain/vinuexplorer-backend`**
repository, not here. Chain config is therefore not auditable from this repo
alone — see §5.

## 3. Fork delta (what this fork changes vs upstream)

The fork is a small, surgical delta over upstream. Major custom features:

1. **Public labels / tags** — label directory (`ui/pages/LabelsDirectory.tsx`),
   per-label address/token search (`ui/pages/AccountsLabelSearch.tsx`), labels in
   search suggest, metadata-hydration hooks (`lib/address/use*Metadata.ts`), and
   new API resources (`lib/api/services/general/label.ts`).
2. **VNS (Vinu Name Service)** — `lib/vns/` (with unit tests).
3. **External auth provider redirect** — `NEXT_PUBLIC_ACCOUNT_AUTH_URL`
   (`configs/app/features/account.ts`, `nextjs/middlewares/account.ts`,
   `ui/snippets/auth/redirectToAuthProvider.ts`): enables account features by
   delegating login to an external provider instead of native OTP/SIWE+reCAPTCHA.
4. **Session-auth proxying rework** — `lib/api/buildUrl.ts` (`shouldProxyResource`)
   and `lib/api/useApiFetch.tsx`: session credentials/CSRF extended to any
   `sessionAuth` resource; cross-origin session APIs routed via `/node-api/proxy`.
5. **Gas-stats enrichment** — `ui/shared/gas/enrichGasData.ts` synthesizes fiat
   price, confirmation times, and last-update timestamp when the backend omits them.
6. **Footer build SHAs** — `ui/snippets/footer/Footer.tsx` shows the frontend
   commit SHA, from the `GIT_COMMIT_SHA` Docker build arg, and the backend API
   version. The footer does not read `GIT_TAG`.
   - `GIT_TAG` (`NEXT_PUBLIC_GIT_TAG`) is a separate version field.
     `docker-publish.yml` builds from branch pushes, so it leaves it empty (a
     branch name is not a version).
   - With it empty, Rollbar and OpenTelemetry, when enabled, report the commit
     SHA as the version.
   - The bug-report version (`lib/hooks/useIssueUrl.tsx:24`) is `<sha>` instead
     of `main+<sha>`.
7. **Public tag submission without a metadata microservice** — admin + metadata
   hosts pointed at the vinuexplorer backend (`configs/app/features/publicTagsSubmission.ts`).

Design records for the tag/VNS features live in `docs/superpowers/`.

## 4. Deployment pipeline

```
 push to main
      │
      ▼
 .github/workflows/docker-publish.yml
   1. checks job  ── reuses checks.yml (ESLint + tsc + envs-validator + Vitest)
   2. build-and-push (needs: checks)
        builds ghcr.io/vinuchain/vinuexplorer-frontend:<short-sha>
        (next build runs inside the Docker build → also a compile gate)
      │
      ▼  (nothing in this repository deploys; the image is only published)
 VinuChain/VinuExplorer-Backend  .github/workflows/deploy.yml
   1. runs on every backend `master` push, or via `workflow_dispatch`
      with the input `frontend_image_tag=<short-sha>`
   2. resolve-frontend-image: the input tag, else this repo's current
      `main` head (8-char SHA); waits up to 25 min for that GHCR tag /
      docker-publish run to succeed
   3. build-test gate → CodeDeploy testnet → mainnet; `bin/deployment/start`
      pins ghcr.io/vinuchain/vinuexplorer-frontend:<tag> on each box
```

Key properties:
- **Immutable per-commit tags only.** Every push publishes exactly one
  `:<short-sha>` tag (8-char SHA). The frontend workflow never advances a
  mutable alias and never deploys directly.
- **No `concurrency:` block in `docker-publish.yml`** — by design (see the
  in-file comment): GH Actions concurrency would silently cancel pending runs and
  skip a commit's image. Deployment serialization is enforced by the backend
  workflow's `concurrency` group and its CodeDeploy active-deployment wait.
- **Deploy coupling.** A push to `main` does not, by itself, change what is
  served: the next backend `master` push (or a `workflow_dispatch` of the
  backend `deploy.yml`) picks up the current `main` short SHA. Check what is
  live with `curl -s https://mainnet.vinuexplorer.org/node-api/config | jq -r
  .envs.NEXT_PUBLIC_GIT_COMMIT_SHA` (same on `testnet.vinuexplorer.org`).
- **Quality gate.** The `checks` job gates `build-and-push`, so a push to `main`
  that fails ESLint, `tsc`, the envs-validator, or Vitest produces **no** new
  GHCR tag. Publishing an image never grants or triggers deployment authority.
  (Added in the audit remediation;
  previously the push→deploy path had no test/lint gate.)
- **Trusted workflow boundary.** `workflow-boundary.yml` runs from the default
  branch via `pull_request_target`, reads the synthetic merge-result workflows
  through the GitHub API, and parses them as data with its protected policy. It
  never checks out or executes pull-request code. The workflow and policy are
  immutable to ordinary PRs, and its required `Workflow boundary` context cannot
  be skipped with the `skip checks` label.
- Upstream's `deploy-main.yml` is demoted to manual-only ("Legacy private image publish").

### Dockerfile COPY-list and Docker layer cache

The Dockerfile (`Dockerfile:13-57`) narrows the `deps` stage's build context to
an explicit hand-curated list of ~35 type/config files, so the `yarn install`
layers depend only on files the install actually reads. If you add a
config/type file that the install depends on (for example via the Chakra
`postinstall` typegen), add it to that COPY block.

`docker-publish.yml` deliberately uses **no** GitHub Actions layer cache
(`cache-from`/`cache-to`). It cost more time than it saved. These are measured
`Build and push` job times from the 12 successful image builds between
15 November and 25 December 2026, the last of them for #86 (`17bb8d23f`):

- 3 builds reused the cached dependency layers and pushed the image after
  581-844 s, against 897-1368 s for the 9 that did not.
- 5 builds spent another 828-1390 s exporting the cache with `mode=max`, because
  a dependency input had changed.
- The mean job time over those 12 builds was 1726 s. Without the cache, the
  expected time is that of the 9 builds without a hit, before any export: a
  projection, not yet measured.

The trade-off is that a build that would have hit the cache now takes longer.
Every image build also downloads its packages again, so it needs the npm registry
and the Alpine mirrors to be reachable even when no dependency changed. If one of
them is down, the run fails and publishes no image; re-run the failed job once it
is back.

## 5. Where runtime config lives

Production envs (chain ID, RPC/API hosts, feature flags, third-party tokens) are
**not** in this repo. They are injected at container-run time from
`VinuChain/vinuexplorer-backend`. `deploy/tools/envs-validator/schema.ts` validates
them. `.env.example` lists integration settings excluded from preset sync.
The following settings are important to this fork.

| Env | Purpose |
| --- | --- |
| `NEXT_PUBLIC_IS_ACCOUNT_SUPPORTED` | Enable private tags / watchlist / API keys / custom ABI. |
| `NEXT_PUBLIC_ACCOUNT_AUTH_URL` | Redirect login to an external auth provider (e.g. `/auth/auth0`) instead of native OTP/SIWE+reCAPTCHA. |
| `NEXT_PUBLIC_ADMIN_SERVICE_API_HOST` | Point at the vinuexplorer backend to enable public tag submission without a separate microservice. |
| `NEXT_PUBLIC_METADATA_SERVICE_API_HOST` | Same backend host; serves tag/label metadata. |

When `NEXT_PUBLIC_ACCOUNT_AUTH_URL` is set, the account feature can run without a
reCAPTCHA site key (auth is delegated to the external provider). `authUrl` is
operator-controlled env, not user input.

## 6. Rollback

Every commit to `main` produces an immutable `:<short-sha>` image tag. To roll
back, the VinuChain release manager runs the backend deploy workflow with the
known-good tag:

```sh
gh workflow run deploy.yml -R VinuChain/VinuExplorer-Backend \
  -f frontend_image_tag=<known-good-short-sha>
```

That redeploys the current backend `master` with the pinned frontend image
through the same build-test gate and testnet-first sequencing; confirm with
`NEXT_PUBLIC_GIT_COMMIT_SHA` at `/node-api/config` on both hosts. Workflows in
this repository must never dispatch it — `.github/workflow-policy/verify.rb`
and `scripts/verify-workflow-boundaries.mjs` reject `gh workflow run` and
Actions-API calls here. An immutable image's existence proves build
provenance; it does not grant deployment authority.

## 7. Upstream tracking

The fork branched just before upstream v2.6.0 and drifts over time. Import upstream
code only up to the licence ceiling, `v2.7.1` (§9); use later upstream work
only as a source of ideas to rebuild clean-room, never as code. Triage upstream
**once a quarter**: refresh the held-commit list (§9), add our new commits to the
[provenance log](UPSTREAM-PROVENANCE.md) and note any upstream fixes worth rebuilding.
Known conflict hotspots when merging upstream: `lib/api/buildUrl.ts` / `lib/api/useApiFetch.tsx` (proxy
rework), `toolkit/hooks/*` (resize-semantics change), `ui/snippets/topBar/TopBarStats.tsx`,
`ui/pages/SearchResults.tsx`, the Dockerfile COPY list vs any upstream restructure,
and the committed Playwright screenshots (need regeneration). Do **not** attempt a
full multi-major upstream rebase in one pass.

## 8. Security currency

The web framework (`next`) and dependency tree should be patched on a days-not-months
cadence for a public explorer. Run `yarn audit` periodically and triage
runtime-reachable High/Critical findings. The fork uses the `resolutions` block in
`package.json` to pin transitive security fixes (e.g. `axios`, `node-forge`, `ws`,
`protobufjs`) without a full upstream merge — follow that pattern for transitive
criticals. Many remaining audit findings are dev/transitive (wallet/web3 libs,
build tooling) pinned deep in upstream's dependency graph. Upstream syncs stop at
the licence ceiling (§9), so fixes for those come from our own dependency bumps
and `resolutions`, not from a later upstream merge.

## 9. Licence and upstream

This fork stays **GPL-3.0** (`LICENSE`). Upstream `blockscout/frontend` moved to
the Blockscout Software Licence, version 1.0 (SPDX `LicenseRef-Blockscout`,
"Effective Date: 2026-04-22"), which is not GPL-compatible. Upstream's licence FAQ
(<https://docs.blockscout.com/devs/blockscout-license>) names frontend v2.8 as the
first release under it and v2.7.1 as the last GPL release.

| | |
| --- | --- |
| Boundary | upstream `be5240d849` on `main` and `780f42d177`, the `v2.7.3` tag commit, both "update license" on **2026-04-21** |
| Ceiling | **`v2.7.1`** = `2cb133d4ffc123537576b712e6617d411e0047f9`, the FAQ's last GPL release |
| Held | `v2.7.2` (`446c409eeb`; GPL-3.0 by its tag's `LICENSE` file), `17636e5b91` (on the release line between v2.7.2 and v2.7.3), and the upstream `main` commits after v2.7.1's branch point `ec170405c2` that predate `be5240d849` |
| Fork base | `fba6438be` is an ancestor of `v2.7.1` |

- **The boundary is 21 April, not v2.8.** v2.7.3 (published 2026-04-21 17:43 UTC)
  already carries the new licence, although the FAQ names v2.8 as the first such
  release. We treat v2.7.3 as relicensed.
- **The rule: don't merge, copy or port anything from the boundary commits on.**
  Rebuild an idea from later upstream work clean-room: a writer who has not read the
  upstream change works from a behaviour-only description written by someone else.
- **Keep held commits out** until we have a written answer from upstream on which
  releases are GPL. Only a PR made after that answer may raise the ceiling, for
  example to `v2.7.2`.
- **Provenance.** A cherry-pick, squash or rewrite of upstream code gets a new SHA
  and can carry any date, so the guard below cannot see it. Audit fork commits
  separately, by comparing `git patch-id --stable`, blob ids and added lines with
  upstream commits past the ceiling, and by reading. The record is in
  [`UPSTREAM-PROVENANCE.md`](UPSTREAM-PROVENANCE.md).

### Licence guard

`.github/workflows/licence-guard.yml` runs one job, `Licence guard`, on every pull
request and every push to `main`, apart from the skip instructions under Limits. It
has no paths filter, no event types and no label or `if:` condition, because a
history-only merge may change ignored paths or no file at all. It is meant to be a
required status check on `main`. On a pull request it checks the PR's merge commit,
so every parent and grandparent the PR brings in is covered. The job:

1. checks out full history (`fetch-depth: 0`) and fails on a shallow checkout;
2. fetches upstream's branches and tags as a commit graph only (`--filter=tree:0`,
   no files) into `refs/upstream/heads/*` and `refs/upstream/tags/*`, with
   `--no-tags` so upstream tags never land in `refs/tags/`. It fails if the fetch
   fails, if `refs/upstream/tags/v2.7.1` is missing or is not `2cb133d4ff`, or if
   `refs/upstream/heads/main` is missing;
3. runs `scripts/licence-guard/check.sh`, which fails when:
   - `LicenseRef-Blockscout` (any case) appears in the path or text of any tracked
     file outside an exact list: the guard's own scripts in
     `scripts/licence-guard/`, this file and `docs/UPSTREAM-PROVENANCE.md`;
   - **live check:** the commit contains any fetched upstream commit that is not an
     ancestor of `v2.7.1` and is not in `docs/licence/upstream-allowlist.txt`. This
     is, in short, `comm -12 <(git rev-list HEAD | LC_ALL=C sort) <(git rev-list --glob='refs/upstream/*' ^refs/upstream/tags/v2.7.1 | LC_ALL=C sort)`.
     It catches v2.7.2, the boundary commits and every later commit reachable
     from upstream's branches and tags at fetch time;
   - **offline check:** the commit contains any SHA in
     `docs/licence/upstream-past-ceiling.txt`, which records the held and boundary
     commits. This check works without the fetch. The file states its command,
     count, limits and refresh procedure;
4. runs the guard's self-tests, `scripts/licence-guard/check.test.sh`, on
   throwaway repositories with synthetic commits;
5. runs `scripts/licence-guard/real-fixture.sh`. It uses `git commit-tree` to
   build an unpushed merge with v2.7.2 as a grandparent, which must fail both
   checks, and checks that a depth-1 clone and a missing or moved `v2.7.1` tag fail.

The guard also fails if the commit's tree has a gitlink (submodule entry), whose
history it cannot see; if the clone has a grafts file, which can hide a commit's
real parents (replace refs are ignored); and if any command it relies on fails or
finds no upstream commits past the ceiling, so a failed or empty fetch fails the
guard.

The live check also flags upstream feature-branch and older release-branch commits
that are not ancestors of v2.7.1, even where they are not relicensed. To import one,
add a provenance entry and a line in `docs/licence/upstream-allowlist.txt` with its
full SHA and its licence, which must be `GPL-2.0-or-later`, `GPL-3.0-only` or
`GPL-3.0-or-later` (not a compound such as `GPL-3.0-only AND ...`), and a reason. A
held commit can never be allow-listed.

It would also flag our own commits if upstream merged a branch of this fork with its
history intact: they would then be upstream commits past the ceiling, and every pull
request here would fail. Check that each flagged commit was on our `main` before
upstream merged it, then allow-list them all in one PR, one line each, with our own
licence (`GPL-3.0-only`) and the upstream merge as the reason. From then on, keep them
out of `docs/licence/upstream-past-ceiling.txt`, as its refresh steps describe.

**Limits.** The guard sees commit SHAs and the marker, not copied code; finding that
is the job of the provenance audit. The marker scan does not read UTF-16 text,
symlink targets or Git LFS content. The live check sees only commits reachable from
upstream's branches and tags when it runs, not deleted branches or the original
commits of squash-merged upstream pull requests. On a pull request the guard runs
the PR's own copy of `.github/workflows/licence-guard.yml`,
`scripts/licence-guard/` and `docs/licence/`. Review any change to those paths as a
change to the guard itself. GitHub doesn't run the workflow at all when the pull
request's head commit, or the pushed commit, has a skip instruction such as
`[skip ci]` in its message. The run on `main` is no backstop for a pull request:
those are usually squash-merged, and then `main` shows no upstream SHA afterwards.
The guard therefore protects `main` only as a required status check, where a skipped or failed
run blocks the merge.

Run the guard locally after the same fetch. Repeat the fetch each time: the guard
can't tell that local upstream refs are out of date.

```sh
git fetch --prune --no-tags --filter=tree:0 https://github.com/blockscout/frontend.git \
  '+refs/heads/*:refs/upstream/heads/*' '+refs/tags/*:refs/upstream/tags/*'
bash scripts/licence-guard/check.sh HEAD
bash scripts/licence-guard/check.test.sh
```

That fetch records the upstream URL as a promisor remote in your clone's config,
so a later `git show` or `git log -p` of an upstream commit downloads its files
on demand. Don't read upstream diffs past the ceiling; use a scratch clone if you
prefer. `scripts/fork-delta.sh` used to fetch upstream tags into `refs/tags/`; if
your clone has them, delete the ones that are not ours before any `git push --tags`.
