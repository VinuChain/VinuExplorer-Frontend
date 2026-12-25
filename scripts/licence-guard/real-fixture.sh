#!/usr/bin/env bash
# Real-commit fixtures for scripts/licence-guard/check.sh. Run it in the CI
# checkout after the upstream commit graph has been fetched into refs/upstream/*.
#
# Usage: bash scripts/licence-guard/real-fixture.sh
#
# 1. Merge-shaped: `git commit-tree` makes a merge of HEAD with upstream v2.7.2
#    (446c409eeb, held past the ceiling), then a child on top, so a real held commit
#    is a grandparent. The guard must fail on both the live and the offline check.
#    commit-tree records only parent SHAs: no upstream tree or file is downloaded,
#    and the two commits stay unreferenced in this runner. Nothing is pushed.
# 2. A depth-1 clone of this checkout must fail the shallow test.
# 3. A full clone with the upstream refs must pass; the same clone with
#    refs/upstream/tags/v2.7.1 missing, or moved to another commit, must fail the
#    ceiling test.
#
# A set-up step that fails stops the script: it must not look like a guard result.
set -uo pipefail
export LC_ALL=C
# Git exports GIT_DIR and friends to hooks and `git rebase -x`. Clear them, so that
# nothing below can act on the caller's repository instead of the fixtures.
LOCAL_VARS=$(git rev-parse --local-env-vars) || exit 1
for name in ${LOCAL_VARS}; do unset "${name}"; done
# These fixtures test the pinned ceiling, so drop any override.
unset LICENCE_GUARD_CEILING_SHA

GUARD="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)/check.sh"
HELD_V272=446c409eeb54274aab90ff371a705f9699cd84ef
CEILING=2cb133d4ffc123537576b712e6617d411e0047f9
die() { echo "::error title=Licence guard fixture::$1"; exit 1; }
TOP=$(git rev-parse --show-toplevel) || die 'not inside a work tree'
cd "${TOP}" || die 'cannot enter the repository root'
WORK=$(mktemp -d) || die 'cannot make a temporary directory'
trap 'rm -rf "${WORK}"' EXIT
OUT="${WORK}/guard.out"
export GIT_AUTHOR_NAME=fixture GIT_AUTHOR_EMAIL=fixture@example.invalid
export GIT_COMMITTER_NAME=fixture GIT_COMMITTER_EMAIL=fixture@example.invalid
passed=0
failed=0

ok() { echo "ok - $1"; passed=$((passed + 1)); }
not_ok() { echo "not ok - $1"; sed 's/^/    | /' "${OUT}"; failed=$((failed + 1)); }
# expect_pass <name>: the last guard run exited 0.
expect_pass() {
  if [ "${rc}" -eq 0 ]; then ok "$1"; else not_ok "$1 (expected pass, rc=${rc})"; fi
}
# expect_fail <name> <pattern>...: the last guard run exited 1 and printed every pattern.
expect_fail() {
  local name="$1" pattern
  shift
  if [ "${rc}" -ne 1 ]; then not_ok "${name} (expected exit 1, rc=${rc})"; return; fi
  for pattern in "$@"; do
    if ! grep -q -F -e "${pattern}" "${OUT}"; then not_ok "${name} (missing: ${pattern})"; return; fi
  done
  ok "${name}"
}

git cat-file -e "${HELD_V272}^{commit}" ||
  die "${HELD_V272} is not in this repository; fetch the upstream commit graph first"

# 1. Merge-shaped fixture with a real held commit as a grandparent of the target.
TREE=$(git rev-parse 'HEAD^{tree}') || die 'cannot read the tree of HEAD'
MERGE=$(git commit-tree "${TREE}" -p HEAD -p "${HELD_V272}" -m 'fixture: merge held upstream v2.7.2') ||
  die 'cannot build the merge fixture'
CHILD=$(git commit-tree "${TREE}" -p "${MERGE}" -m 'fixture: one commit on top') ||
  die 'cannot build the child fixture'
echo "fixture target ${CHILD} (merge ${MERGE} of HEAD and ${HELD_V272})"
bash "${GUARD}" "${CHILD}" > "${OUT}" 2>&1
rc=$?
expect_fail 'held v2.7.2 as a grandparent fails both checks' \
  "live check: ${CHILD} contains upstream commit ${HELD_V272}" \
  "offline check: ${CHILD} contains held upstream commit ${HELD_V272}"

# 2 and 3 run in local clones so this checkout's refs are never changed.
# Upstream refs are copied with update-ref: they point at commits whose trees
# were never fetched, so a fetch's connectivity check would refuse them.
copy_upstream_refs() {
  git for-each-ref --format='create %(refname) %(objectname)' 'refs/upstream/' |
    git -C "$1" update-ref --stdin
}

SHALLOW="${WORK}/shallow"
git clone -q --no-local --depth 1 --no-checkout "${TOP}" "${SHALLOW}" || die 'cannot make the depth-1 clone'
(cd "${SHALLOW}" && bash "${GUARD}" HEAD) > "${OUT}" 2>&1
rc=$?
expect_fail 'depth-1 clone fails the shallow test' \
  "shallow repository (git rev-parse --is-shallow-repository printed 'true')"

FULL="${WORK}/full"
git clone -q --shared --no-checkout "${TOP}" "${FULL}" || die 'cannot make the full clone'
copy_upstream_refs "${FULL}" || die 'cannot copy the upstream refs'
(cd "${FULL}" && bash "${GUARD}" HEAD) > "${OUT}" 2>&1
rc=$?
expect_pass 'full clone passes before its ceiling tag is touched'
git -C "${FULL}" update-ref -d refs/upstream/tags/v2.7.1 || die 'cannot delete the ceiling tag'
(cd "${FULL}" && bash "${GUARD}" HEAD) > "${OUT}" 2>&1
rc=$?
expect_fail 'missing v2.7.1 tag fails' 'refs/upstream/tags/v2.7.1 is missing'
git -C "${FULL}" update-ref refs/upstream/tags/v2.7.1 "${HELD_V272}" || die 'cannot move the ceiling tag'
(cd "${FULL}" && bash "${GUARD}" HEAD) > "${OUT}" 2>&1
rc=$?
expect_fail 'moved v2.7.1 tag fails' "refs/upstream/tags/v2.7.1 is ${HELD_V272}, expected ${CEILING}"

echo "${passed} passed, ${failed} failed"
[ "${failed}" -eq 0 ]
