#!/usr/bin/env bash
# Reproducible fork-delta inventory against the upstream merge-base (docs/FORK.md §1),
# reported against the pinned licence ceiling and, separately, the real latest
# upstream release (docs/FORK.md, "Licence and upstream").
# Usage: scripts/fork-delta.sh [--names]
set -euo pipefail
UPSTREAM_BASE=fba6438bec0a7d8b072799d997ab7d82f6159b80  # merge-base with blockscout/frontend main (2025-12-13; 33 commits before v2.6.0, nearest tag v2.5.0-alpha)
CEILING_TAG=v2.7.1                                     # last GPL-3.0 upstream release we may import from
CEILING_SHA=2cb133d4ffc123537576b712e6617d411e0047f9
UPSTREAM_URL=https://github.com/blockscout/frontend.git
FORK_BRANCH=main
cd "$(git rev-parse --show-toplevel)"
# Fetch the canonical URL, commit graph only, into its own namespace: --no-tags keeps
# upstream tags (most of them past the ceiling) out of refs/tags, so a later
# `git push --tags` cannot publish them, and a stray remote named "upstream" cannot
# skew the numbers. Same refspecs as .github/workflows/licence-guard.yml;
# --prune drops refs upstream has deleted, which could also block the fetch.
# Side effect: git records the URL as a promisor remote (tree:0) in this clone's
# config, so a later `git show`/`git log -p` of an upstream commit downloads its
# files on demand. Don't read upstream diffs past the ceiling (docs/FORK.md §9);
# run this in a scratch clone if you want to keep your clone untouched.
git fetch --quiet --prune --no-tags --filter=tree:0 "${UPSTREAM_URL}" \
  '+refs/heads/*:refs/upstream/heads/*' '+refs/tags/*:refs/upstream/tags/*'
UPSTREAM_MAIN=refs/upstream/heads/main
CEILING_REF="refs/upstream/tags/${CEILING_TAG}"
BASE_CHECK_REF="${FORK_BRANCH}"; git rev-parse --verify -q "${FORK_BRANCH}" >/dev/null || BASE_CHECK_REF=HEAD
ACTUAL_BASE=$(git merge-base "${BASE_CHECK_REF}" "${UPSTREAM_MAIN}")
echo "UPSTREAM_BASE ${UPSTREAM_BASE}"
[ "${ACTUAL_BASE}" = "${UPSTREAM_BASE}" ] || echo "WARNING: merge-base of ${BASE_CHECK_REF} with upstream main is ${ACTUAL_BASE}; update UPSTREAM_BASE here and in docs/FORK.md"
echo "delta vs upstream base: $(git diff --shortstat "${UPSTREAM_BASE}" HEAD)"
echo "fork commits ahead of base:  $(git rev-list --count "${UPSTREAM_BASE}..HEAD")"
echo "upstream commits since base: $(git rev-list --count "${UPSTREAM_BASE}..${UPSTREAM_MAIN}") (upstream main @ $(git rev-parse --short "${UPSTREAM_MAIN}"))"

ACTUAL_CEILING=$(git rev-parse --verify -q "${CEILING_REF}^{commit}" || true)
if [ "${ACTUAL_CEILING}" = "${CEILING_SHA}" ]; then
  echo "licence ceiling: ${CEILING_TAG} @ ${CEILING_SHA:0:10} (pinned; import nothing past it, see docs/FORK.md)"
else
  echo "WARNING: upstream ${CEILING_TAG} is '${ACTUAL_CEILING:-missing}', pinned ${CEILING_SHA}; stop and check docs/FORK.md"
  exit 1
fi
echo "  upstream main commits past the ceiling: $(git rev-list --count "${UPSTREAM_MAIN}" "^${CEILING_REF}")"
echo "  ceiling is an ancestor of the fork: $(git merge-base --is-ancestor "${CEILING_REF}" HEAD && echo yes || echo no) (fork base is an ancestor of it: $(git merge-base --is-ancestor "${UPSTREAM_BASE}" "${CEILING_REF}" && echo yes || echo no))"

# Highest vX.Y.Z by version across every upstream tag, on any branch; this is not
# limited to tags reachable from upstream main, which lag the release branches.
# Git sorts the versions, because BSD sort has no -V. Only "no tag matched" (grep
# status 1) is tolerated; any other failure stops the script.
latest_release() {
  git for-each-ref --sort=version:refname --format='%(refname:lstrip=3)' "$@" refs/upstream/tags/ |
    { grep -E '^v[0-9]+\.[0-9]+\.[0-9]+$' || [ $? -eq 1 ]; } | tail -1
}
LATEST_TAG=$(latest_release)
LATEST_ON_MAIN=$(latest_release --merged "${UPSTREAM_MAIN}")
if [ -n "${LATEST_TAG}" ]; then
  echo "latest upstream release: ${LATEST_TAG} @ $(git rev-parse --short "refs/upstream/tags/${LATEST_TAG}^{commit}") ($(git log -1 --format=%cs "refs/upstream/tags/${LATEST_TAG}^{commit}"); $([ "${LATEST_TAG}" = "${CEILING_TAG}" ] && echo "the ceiling itself" || echo "past the ceiling, not importable"))"
else
  echo "latest upstream release: none found"
fi
echo "  latest release tag reachable from upstream main: ${LATEST_ON_MAIN:-none}"
if [ "${1:-}" = "--names" ]; then git diff --name-only "${UPSTREAM_BASE}" HEAD; fi
