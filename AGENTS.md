# Agent guide

VinuExplorer Frontend is a **public** fork of `blockscout/frontend`.

- Fork background, licence and upstream rules: [docs/FORK.md](docs/FORK.md)
- Setup and tests: [docs/CONTRIBUTING.md](docs/CONTRIBUTING.md). Parts of its
  pull request section are still upstream's, such as the reviewers. Where it differs from
  the rules below, the rules below win.

## Always name the repo

Pull requests, comments and pushes go to `VinuChain/VinuExplorer-Frontend` (`origin`).
`blockscout/frontend` (`upstream`) is read-only for us: never push to it or open anything
on it.

- **`gh` picks upstream by default.** In a fork with an `upstream` remote and no default
  repo set, a bare `gh pr create`, `gh pr view 12` or `gh pr checks` acts on
  `blockscout/frontend`. Put `-R VinuChain/VinuExplorer-Frontend` on every `gh` command
  that takes it, or use the full pull request URL. With `gh api` and `gh repo view`, write
  the repo out.
- **Open pull requests with**
  `gh pr create -R VinuChain/VinuExplorer-Frontend --base main --head <branch>`.
  Check that the URL it prints starts with
  `https://github.com/VinuChain/VinuExplorer-Frontend/`.
- **Tools without a repo setting** can make the same mistake. T3 Code's
  `pull_request_create` can fail here, because it sometimes looks for
  `blockscout/frontend`. If it does, use the `gh` command above, then link the pull request
  by its URL. This is a defect in the tool, so track it the way your own rules say.
- Issues are turned off in this repo. File a problem where your own rules say. If they
  don't name a place, report it to whoever gave you the task.
- `package.json` still carries upstream's name and homepage on purpose. They don't say
  where pull requests go.

## Everything here is public

Branch names, commits, pull request text, comments and docs are all public, and an edit or
a force-push doesn't fully remove them.

- Leave out infrastructure, secrets, unfixed security problems and private tickets.
- Write only what you have proven. State a rule as a rule. Don't write that the code meets
  it, or that an audit is complete, unless that was proven for the whole repo.

## Windows

- From Git Bash, build the icon sprite with `bash ./deploy/scripts/build_sprite.sh`. In
  PowerShell, a bare `bash` can start WSL instead. The script needs `yarn` and `jq` on your
  PATH. `yarn svg:build-sprite` can exit 0 without building anything, so check that the
  sprite file was written.
- `next build` can fail with `EMFILE` (too many open files). If it does, use the
  "Production build" check on the pull request as the proof, and say so.
- Install with `HUSKY=0` in a git worktree. Otherwise the install changes
  `core.hooksPath` for every worktree of the clone.
- Set `PLAYWRIGHT_SKIP_BROWSER_GC=1` for `playwright install`. Without it, Playwright can
  delete browser builds that other projects use.
- In Git Bash, put `MSYS_NO_PATHCONV=1` before `gh api /...`. Otherwise the leading slash
  turns into a Windows path.
