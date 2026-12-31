#!/usr/bin/env bash
# Self-tests for scripts/licence-guard/check.sh on throwaway local repositories
# with synthetic commits: a fake refs/upstream/tags/v2.7.1, a fake upstream
# commit after it, and fork commits. Nothing here touches the network or the
# repository it is run from.
#
# Usage: bash scripts/licence-guard/check.test.sh
set -uo pipefail
export LC_ALL=C
# Git exports GIT_DIR and friends to hooks and `git rebase -x`. Clear them, so that
# nothing below can act on the caller's repository instead of the fixtures.
LOCAL_VARS=$(git rev-parse --local-env-vars) || exit 1
for name in ${LOCAL_VARS}; do unset "${name}"; done

GUARD="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)/check.sh"
WORK=$(mktemp -d) || exit 1
trap 'rm -rf "${WORK}"' EXIT
export GIT_AUTHOR_NAME=fixture GIT_AUTHOR_EMAIL=fixture@example.invalid
export GIT_COMMITTER_NAME=fixture GIT_COMMITTER_EMAIL=fixture@example.invalid
export GIT_CONFIG_NOSYSTEM=1 GIT_CONFIG_GLOBAL=/dev/null

MARKER_LINE='// SPDX-License-Identifier: LicenseRef-Blockscout'
passed=0
failed=0
OUT="${WORK}/guard.out"

ok() { echo "ok - $1"; passed=$((passed + 1)); }
not_ok() { echo "not ok - $1"; sed 's/^/    | /' "${OUT}"; failed=$((failed + 1)); }

# run_guard <repo> [<target>]: runs the guard, output to $OUT, sets $rc. SHIMS, when
# set, is a directory put first on PATH to replace a command the guard calls.
SHIMS=
run_guard() {
  (cd "$1" && PATH="${SHIMS:+${SHIMS}:}${PATH}" LICENCE_GUARD_CEILING_SHA="${CEILING}" bash "${GUARD}" "${2-HEAD}") > "${OUT}" 2>&1
  rc=$?
}
expect_pass() {
  if [ "${rc}" -eq 0 ] && grep -q -F 'Licence guard: passed.' "${OUT}"; then ok "$1"; else not_ok "$1 (expected pass, rc=${rc})"; fi
}
# expect_fail <name> <text>...: every fixed string must appear in the output.
expect_fail() {
  local name="$1" pattern
  shift
  if [ "${rc}" -ne 1 ]; then not_ok "${name} (expected exit 1, rc=${rc})"; return; fi
  for pattern in "$@"; do
    if ! grep -q -F -e "${pattern}" "${OUT}"; then not_ok "${name} (missing: ${pattern})"; return; fi
  done
  ok "${name}"
}
# expect_absent <name> <text>: the fixed string must not appear in the output.
expect_absent() {
  if grep -q -F -e "$2" "${OUT}"; then not_ok "$1 (unexpected: $2)"; else ok "$1"; fi
}

# A set-up step that fails stops the suite. Otherwise HEAD stays on an earlier commit,
# which may pass or fail for its own reasons.
die() { echo "cannot build the fixture: $1"; exit 1; }
save() { # save <message>: commits everything
  if ! { git add . && git commit -q -m "$1"; }; then die "$1"; fi
}

write_lists() { # write_lists <held sha> [<allow-list line>]
  mkdir -p docs/licence
  printf '# Held commits\n# Count: 1\n\n%s\n' "$1" > docs/licence/upstream-past-ceiling.txt
  printf '# Allow-list\n%s\n' "${2:-}" > docs/licence/upstream-allowlist.txt
}

# --- Fixture -----------------------------------------------------------------
# C0 (ceiling) <- U1 (fake upstream past the ceiling, refs/upstream/heads/main)
#    \
#     F1 (fork commit over the ceiling, HEAD of main)
REPO="${WORK}/repo"
# The lists hold 40-character SHAs, whatever hash this git uses for new repositories.
git init -q -b main --object-format=sha1 "${REPO}" || exit 1
cd "${REPO}" || exit 1
git config commit.gpgsign false
echo ceiling > ceiling.txt
save 'ceiling'
CEILING=$(git rev-parse HEAD)
git update-ref refs/upstream/tags/v2.7.1 "${CEILING}"
git checkout -q -b upstream-work
echo past-ceiling > upstream.txt
save 'upstream past the ceiling'
U1=$(git rev-parse HEAD)
git update-ref refs/upstream/heads/main "${U1}"
git checkout -q -b upstream-other "${CEILING}"
echo other > other.txt
save 'another upstream commit past the ceiling'
U2=$(git rev-parse HEAD)
git checkout -q main
git branch -q -D upstream-work upstream-other
mkdir -p src
echo 'export const app = 1;' > src/app.ts
write_lists "${U1}"
save 'fork commit'
F1=$(git rev-parse HEAD)
UNRELATED=ffffffffffffffffffffffffffffffffffffffff

# --- (1) Fork commit over the ceiling passes ---------------------------------
run_guard "${REPO}"
expect_pass 'fork commit over the ceiling passes'

# --- (2) Merge-shaped: fork commit, merge of U1, one commit on top -----------
git checkout -q -b merge "${F1}"
git merge -q --no-ff "${U1}" -m 'merge upstream past the ceiling' || die 'merge of U1'
echo on-top > on-top.txt
save 'one commit on top'
MERGED=$(git rev-parse HEAD)
run_guard "${REPO}"
expect_fail 'grandparent past the ceiling fails both checks' \
  "live check: HEAD contains upstream commit ${U1}" \
  "offline check: HEAD contains held upstream commit ${U1}"

# Live check alone: the held list no longer names U1.
write_lists "${UNRELATED}"
save 'held list without U1'
run_guard "${REPO}"
expect_fail 'live check fails on its own' "live check: HEAD contains upstream commit ${U1}"
expect_absent 'offline check is silent when the list lacks the SHA' 'offline check:'

# Offline check alone: upstream main moved to U2, so U1 is no longer under
# refs/upstream (rewritten or unfetched upstream history).
git checkout -q "${MERGED}"
git update-ref refs/upstream/heads/main "${U2}"
run_guard "${REPO}"
expect_fail 'offline check fails on its own' "offline check: HEAD contains held upstream commit ${U1}"
expect_absent 'live check is silent when upstream refs lack the SHA' 'live check:'
git update-ref refs/upstream/heads/main "${U1}"

# An explicit target is checked, not the checkout.
git checkout -q "${F1}"
run_guard "${REPO}" "${MERGED}"
expect_fail 'explicit target revision is the one checked' "live check: ${MERGED} contains upstream commit ${U1}"

# A replace ref that drops the upstream parent hides nothing.
git replace --graft "${MERGED}^" "${F1}"
run_guard "${REPO}" "${MERGED}"
expect_fail 'replace ref cannot hide an upstream parent' \
  "live check: ${MERGED} contains upstream commit ${U1}" \
  "offline check: ${MERGED} contains held upstream commit ${U1}"
git replace -d "$(git rev-parse "${MERGED}^")" > /dev/null
# A grafts file, or GIT_GRAFT_FILE, that drops the upstream parent is refused.
echo "$(git rev-parse "${MERGED}^") ${F1}" > .git/info/grafts
run_guard "${REPO}" "${MERGED}"
expect_fail 'grafts file fails' 'grafts exists'
mv .git/info/grafts "${WORK}/grafts"
export GIT_GRAFT_FILE="${WORK}/grafts"
run_guard "${REPO}" "${MERGED}"
unset GIT_GRAFT_FILE
expect_fail 'GIT_GRAFT_FILE fails and is ignored' 'GIT_GRAFT_FILE is set' "live check: ${MERGED} contains upstream commit ${U1}"

# A commit-graph cache that leaves out the upstream parent hides nothing. Git does not
# check the cache against the commits, so edit it: a commit's entry starts with its
# tree id, and the second parent is 4 bytes at offset 24 (0x70000000 means "none").
MERGE="${MERGED}^"
GRAPH=.git/objects/info/commit-graph
git commit-graph write --reachable 2> /dev/null || die 'commit-graph'
chmod u+w "${GRAPH}"
AT=$(od -An -v -tx1 "${GRAPH}" | tr -d ' \n' | awk -v tree="$(git rev-parse "${MERGE}^{tree}")" '{ print index($0, tree) }')
if [ "${AT}" -eq 0 ] || [ $((AT % 2)) -eq 0 ]; then die 'commit-graph entry not found'; fi
printf '\160\000\000\000' | dd of="${GRAPH}" bs=1 seek=$(((AT - 1) / 2 + 24)) conv=notrunc 2> /dev/null || die 'commit-graph edit'
if git -c core.commitGraph=true rev-list "${MERGED}" | grep -q "${U1}"; then die 'commit-graph still shows the upstream parent'; fi
run_guard "${REPO}" "${MERGED}"
expect_fail 'commit-graph cache cannot hide an upstream parent' \
  "live check: ${MERGED} contains upstream commit ${U1}" \
  "offline check: ${MERGED} contains held upstream commit ${U1}"
# Nor when the caller's environment has git's own test switch, which forces the cache on.
export GIT_TEST_COMMIT_GRAPH=1
run_guard "${REPO}" "${MERGED}"
unset GIT_TEST_COMMIT_GRAPH
expect_fail 'commit-graph cache forced by the environment cannot hide an upstream parent' \
  "live check: ${MERGED} contains upstream commit ${U1}" \
  "offline check: ${MERGED} contains held upstream commit ${U1}"
rm -f "${GRAPH}"

# A command that fails must never read as "nothing found".
for tool in sort comm; do
  SHIMS="${WORK}/shim-${tool}"
  mkdir -p "${SHIMS}"
  printf '#!/bin/sh\nexit 2\n' > "${SHIMS}/${tool}"
  chmod +x "${SHIMS}/${tool}"
  run_guard "${REPO}" "${F1}"
  expect_fail "failing ${tool} fails the guard" "${tool} failed: the results below are incomplete"
done
# Nor may a git grep that reports a match but names no file.
SHIMS="${WORK}/shim-git"
mkdir -p "${SHIMS}"
REAL_GIT=$(command -v git)
export REAL_GIT
cat > "${SHIMS}/git" <<'SHIM'
#!/bin/sh
for arg; do if [ "$arg" = grep ]; then exit 0; fi; done
exec "$REAL_GIT" "$@"
SHIM
chmod +x "${SHIMS}/git"
run_guard "${REPO}" "${F1}"
expect_fail 'git grep match without a file fails' 'git grep reported a match but listed no file'
SHIMS=

# Allow-list: a GPL line for a non-held commit lets the live check pass it.
git checkout -q -b allow "${MERGED}"
write_lists "${UNRELATED}" "${U1} GPL-3.0-only fixture backport"
save 'allow-list U1'
run_guard "${REPO}"
expect_pass 'allow-listed non-held commit passes'
# A held commit can never be allow-listed.
write_lists "${U1}" "${U1} GPL-3.0-only fixture backport"
save 'allow-list a held commit'
run_guard "${REPO}"
expect_fail 'allow-listing a held commit fails' "${U1} is a held commit and cannot be allow-listed" 'offline check:'
# An allow-list line without a GPL licence is rejected.
write_lists "${UNRELATED}" "${U1} fixture backport"
save 'allow-list line without a licence'
run_guard "${REPO}"
expect_fail 'allow-list line without a GPL licence fails' 'upstream-allowlist.txt: malformed line' "live check: HEAD contains upstream commit ${U1}"
# So is one whose licence a GPL-3.0 project cannot include, or that is no SPDX id.
for licence in GPL-2.0-only GPL-foo; do
  write_lists "${UNRELATED}" "${U1} ${licence} fixture backport"
  save "allow-list line with ${licence}"
  run_guard "${REPO}"
  expect_fail "allow-list line with ${licence} fails" 'upstream-allowlist.txt: malformed line' "live check: HEAD contains upstream commit ${U1}"
done
# So is a compound expression that starts with a GPL licence.
write_lists "${UNRELATED}" "${U1} GPL-3.0-only AND BUSL-1.1 fixture backport"
save 'allow-list line with a compound licence'
run_guard "${REPO}"
expect_fail 'allow-list line with a compound licence fails' 'upstream-allowlist.txt: compound licence expression' "live check: HEAD contains upstream commit ${U1}"
git checkout -q main
git branch -q -D allow merge

# --- List integrity ---------------------------------------------------------
git checkout -q -b lists "${F1}"
printf '# Count: 2\n%s\n' "${U1}" > docs/licence/upstream-past-ceiling.txt
save 'count mismatch'
run_guard "${REPO}"
expect_fail 'held list count mismatch fails' "states '# Count: 2' but lists 1 commits"
printf '# Count: 2\n%s\n%s\n' "${U1}" "${U1}" > docs/licence/upstream-past-ceiling.txt
save 'duplicate sha'
run_guard "${REPO}"
expect_fail 'duplicate SHA in the held list fails' 'upstream-past-ceiling.txt lists a commit more than once'
printf '# Count: 1\n%s\n' "${U1:0:12}" > docs/licence/upstream-past-ceiling.txt
save 'short sha'
run_guard "${REPO}"
expect_fail 'abbreviated SHA in the held list fails' 'upstream-past-ceiling.txt: malformed line'
git rm -q docs/licence/upstream-past-ceiling.txt
git commit -q -m 'no held list' || die 'no held list'
run_guard "${REPO}"
expect_fail 'missing held list fails' 'upstream-past-ceiling.txt is missing'
git checkout -q main
git branch -q -D lists

# --- (3) Shallow checkout, missing and moved ceiling --------------------------
SHALLOW="${WORK}/shallow"
git clone -q --no-local --depth 1 "${REPO}" "${SHALLOW}" || exit 1
git -C "${SHALLOW}" fetch -q --depth 1 origin '+refs/upstream/*:refs/upstream/*'
run_guard "${SHALLOW}"
expect_fail 'shallow checkout (depth 1) fails' "shallow repository (git rev-parse --is-shallow-repository printed 'true')"

git update-ref -d refs/upstream/tags/v2.7.1
run_guard "${REPO}"
expect_fail 'missing ceiling tag fails' 'refs/upstream/tags/v2.7.1 is missing'
git update-ref refs/upstream/tags/v2.7.1 "${U1}"
run_guard "${REPO}"
expect_fail 'moved ceiling tag fails' "refs/upstream/tags/v2.7.1 is ${U1}, expected ${CEILING}"
git update-ref refs/upstream/tags/v2.7.1 "${CEILING}"
run_guard "${REPO}"
expect_pass 'restored ceiling tag passes'

# --- (4) Marker fixtures ------------------------------------------------------
git checkout -q -b marker main
echo "${MARKER_LINE}" >> src/app.ts
save 'marker in a source file'
run_guard "${REPO}"
expect_fail 'marker in a source file fails' 'src/app.ts contains LicenseRef-Blockscout'
# From a sibling directory: the scan covers the whole tree, not the current directory.
run_guard "${REPO}/docs"
expect_fail 'marker found when run from another subdirectory' 'src/app.ts contains LicenseRef-Blockscout'
git checkout -q -- . && git reset -q --hard "${F1}"
mkdir -p vendor
echo '/* spdx-license-identifier: licenseref-blockscout */' > vendor/lib.js
save 'lower-case marker in a vendored file'
run_guard "${REPO}"
expect_fail 'lower-case marker in a vendored file fails' 'vendor/lib.js contains LicenseRef-Blockscout'
git reset -q --hard "${F1}"
for path in docs/FORK.md.bak nested/docs/FORK.md scripts/licence-guard/other.sh; do
  mkdir -p "$(dirname "${path}")"
  echo "${MARKER_LINE}" > "${path}"
done
save 'marker in look-alike paths'
run_guard "${REPO}"
expect_fail 'marker in look-alike paths fails' \
  'docs/FORK.md.bak contains' 'nested/docs/FORK.md contains' 'scripts/licence-guard/other.sh contains'
git reset -q --hard "${F1}"
for path in docs/FORK.md docs/UPSTREAM-PROVENANCE.md scripts/licence-guard/check.sh \
  scripts/licence-guard/check.test.sh scripts/licence-guard/real-fixture.sh; do
  mkdir -p "$(dirname "${path}")"
  echo "${MARKER_LINE}" > "${path}"
done
save 'marker in the excluded files'
[ "$(git grep -l -F LicenseRef-Blockscout HEAD | wc -l)" -eq 5 ] || die 'marker in the excluded files'
run_guard "${REPO}"
expect_pass 'marker in the guard files and excluded docs passes'
# Forced colour must not change the paths the guard compares.
{ git config color.ui always && git config color.grep always; } || die 'forced colour'
run_guard "${REPO}"
expect_pass 'forced colour output does not break the exclusions'
git config --unset color.ui
git config --unset color.grep
# The marker in a path alone is caught (the usual REUSE layout), in any case.
git reset -q --hard "${F1}"
mkdir -p LICENSES
echo 'licence text' > LICENSES/licenseref-blockscout.txt
save 'marker in a path'
run_guard "${REPO}"
expect_fail 'marker in a path fails' 'the path LICENSES/licenseref-blockscout.txt names LicenseRef-Blockscout'
# A path with a newline cannot pose as two excluded paths. Built in a separate
# index and never checked out, with git's Windows path check off, because Windows
# cannot store such a path.
git config core.quotePath false
BLOB=$(echo "${MARKER_LINE}" | git hash-object -w --stdin)
export GIT_INDEX_FILE="${WORK}/newline.index"
git read-tree "${F1}"
printf '100644 %s\t%s\0' "${BLOB}" $'docs/FORK.md\ndocs/FORK.md' | git -c core.protectNTFS=false update-index -z --index-info
NEWLINE_TREE=$(git -c core.protectNTFS=false write-tree)
unset GIT_INDEX_FILE
if [ -z "${NEWLINE_TREE}" ] || [ "${NEWLINE_TREE}" = "$(git rev-parse "${F1}^{tree}")" ]; then
  die 'path with a newline'
fi
NEWLINE=$(git commit-tree "${NEWLINE_TREE}" -p "${F1}" -m 'marker in a path with a newline')
run_guard "${REPO}" "${NEWLINE}"
expect_fail 'marker in a path with a newline fails' 'docs/FORK.md%0Adocs/FORK.md contains LicenseRef-Blockscout'
git config --unset core.quotePath
git checkout -q main
git branch -q -D marker

# --- Upstream graph and history failures ------------------------------------
# An upstream commit reachable only from an upstream tag is caught too.
git checkout -q -b tag-only "${F1}"
U3=$(git commit-tree "$(git rev-parse "${CEILING}^{tree}")" -p "${CEILING}" -m 'tagged-only upstream commit')
git update-ref refs/upstream/tags/v9.9.9 "${U3}"
git merge -q --no-ff "${U3}" -m 'merge a tagged-only upstream commit' || die 'merge of U3'
run_guard "${REPO}"
expect_fail 'upstream commit reachable only from a tag fails the live check' "live check: HEAD contains upstream commit ${U3}"
git checkout -q main
git branch -q -D tag-only
git update-ref -d refs/upstream/tags/v9.9.9

# No upstream commits past the ceiling means the fetch is missing or incomplete.
git update-ref refs/upstream/heads/main "${CEILING}"
run_guard "${REPO}"
expect_fail 'empty upstream graph past the ceiling fails' 'no upstream commits past the ceiling were found'
# So does a missing upstream main, even when another ref is past the ceiling.
git update-ref refs/upstream/heads/other "${U2}"
git update-ref -d refs/upstream/heads/main
run_guard "${REPO}"
expect_fail 'missing upstream main fails' 'refs/upstream/heads/main is missing'
expect_absent 'the other upstream ref is still counted' 'no upstream commits past the ceiling were found'
git update-ref -d refs/upstream/heads/other
git update-ref refs/upstream/heads/main "${U1}"

# A broken upstream ref (a commit whose parent is missing) fails, never passes.
TREE0=$(git rev-parse "${CEILING}^{tree}")
BROKEN=$(printf 'tree %s\nparent %s\nauthor f <f@example.invalid> 0 +0000\ncommitter f <f@example.invalid> 0 +0000\n\nbroken\n' \
  "${TREE0}" 1111111111111111111111111111111111111111 | git hash-object -t commit -w --stdin)
git update-ref refs/upstream/heads/zz-broken "${BROKEN}"
run_guard "${REPO}"
expect_fail 'broken upstream ref fails' 'the upstream graph is incomplete'
git update-ref -d refs/upstream/heads/zz-broken
# A broken target history fails too.
run_guard "${REPO}" "${BROKEN}"
expect_fail 'broken target history fails' 'the target history is incomplete'

# A gitlink (submodule entry) is refused: history checks cannot see through it.
git checkout -q -b gitlink main
git update-index --add --cacheinfo "160000,${U1},vendor/upstream-frontend"
git commit -q -m 'gitlink to an upstream commit' || die 'gitlink'
run_guard "${REPO}"
expect_fail 'gitlink fails' "vendor/upstream-frontend is a gitlink (submodule) to ${U1}"
git checkout -q main
git branch -q -D gitlink

# CRLF line endings in the held list still parse, count included.
git checkout -q -b crlf main
printf '# Held commits\r\n# Count: 1\r\n\r\n%s\r\n' "${U1}" > docs/licence/upstream-past-ceiling.txt
save 'CRLF held list'
run_guard "${REPO}"
expect_pass 'CRLF held list parses'
git checkout -q main
git branch -q -D crlf

# --- Bad target -------------------------------------------------------------
run_guard "${REPO}" does-not-exist
expect_fail 'unknown target fails' "target 'does-not-exist' is not a commit"
run_guard "${REPO}" ''
expect_fail 'empty target fails instead of checking HEAD' "target '' is not a commit"

echo "${passed} passed, ${failed} failed"
[ "${failed}" -eq 0 ]
