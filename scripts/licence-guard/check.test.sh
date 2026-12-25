#!/usr/bin/env bash
# Self-tests for scripts/licence-guard/check.sh on throwaway local repositories
# with synthetic commits: a fake refs/upstream/tags/v2.7.1, a fake upstream
# commit after it, and fork commits. Nothing here touches the network or the
# repository it is run from.
#
# Usage: bash scripts/licence-guard/check.test.sh
set -uo pipefail
export LC_ALL=C

GUARD="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)/check.sh"
WORK=$(mktemp -d)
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

# run_guard <repo> [<target>]: runs the guard, output to $OUT, sets $rc.
run_guard() {
  (cd "$1" && LICENCE_GUARD_CEILING_SHA="${CEILING}" bash "${GUARD}" "${2:-HEAD}") > "${OUT}" 2>&1
  rc=$?
}
expect_pass() {
  if [ "${rc}" -eq 0 ] && grep -q 'Licence guard: passed.' "${OUT}"; then ok "$1"; else not_ok "$1 (expected pass, rc=${rc})"; fi
}
# expect_fail <name> <pattern>...: every pattern must appear in the output.
expect_fail() {
  local name="$1" pattern
  shift
  if [ "${rc}" -ne 1 ]; then not_ok "${name} (expected exit 1, rc=${rc})"; return; fi
  for pattern in "$@"; do
    if ! grep -q -e "${pattern}" "${OUT}"; then not_ok "${name} (missing: ${pattern})"; return; fi
  done
  ok "${name}"
}
# expect_absent <name> <pattern>: the pattern must not appear in the output.
expect_absent() {
  if grep -q -e "$2" "${OUT}"; then not_ok "$1 (unexpected: $2)"; else ok "$1"; fi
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
git init -q -b main "${REPO}"
cd "${REPO}" || exit 1
git config commit.gpgsign false
echo ceiling > ceiling.txt
git add . && git commit -q -m 'ceiling'
CEILING=$(git rev-parse HEAD)
git update-ref refs/upstream/tags/v2.7.1 "${CEILING}"
git checkout -q -b upstream-work
echo past-ceiling > upstream.txt
git add . && git commit -q -m 'upstream past the ceiling'
U1=$(git rev-parse HEAD)
git update-ref refs/upstream/heads/main "${U1}"
git checkout -q main
git branch -q -D upstream-work
mkdir -p src
echo 'export const app = 1;' > src/app.ts
write_lists "${U1}"
git add . && git commit -q -m 'fork commit'
F1=$(git rev-parse HEAD)
UNRELATED=ffffffffffffffffffffffffffffffffffffffff

# --- (1) Fork commit over the ceiling passes ---------------------------------
run_guard "${REPO}"
expect_pass 'fork commit over the ceiling passes'

# --- (2) Merge-shaped: fork commit, merge of U1, one commit on top -----------
git checkout -q -b merge "${F1}"
git merge -q --no-ff "${U1}" -m 'merge upstream past the ceiling'
echo on-top > on-top.txt
git add . && git commit -q -m 'one commit on top'
MERGED=$(git rev-parse HEAD)
run_guard "${REPO}"
expect_fail 'grandparent past the ceiling fails both checks' \
  "live check: HEAD contains upstream commit ${U1}" \
  "offline check: HEAD contains held upstream commit ${U1}"

# Live check alone: the held list no longer names U1.
write_lists "${UNRELATED}"
git add . && git commit -q -m 'held list without U1'
run_guard "${REPO}"
expect_fail 'live check fails on its own' "live check: HEAD contains upstream commit ${U1}"
expect_absent 'offline check is silent when the list lacks the SHA' 'offline check:'

# Offline check alone: U1 is no longer under refs/upstream (moved or unfetched).
git checkout -q "${MERGED}"
git update-ref -d refs/upstream/heads/main
run_guard "${REPO}"
expect_fail 'offline check fails on its own' "offline check: HEAD contains held upstream commit ${U1}"
expect_absent 'live check is silent when upstream refs lack the SHA' 'live check:'
git update-ref refs/upstream/heads/main "${U1}"

# An explicit target is checked, not the checkout.
git checkout -q "${F1}"
run_guard "${REPO}" "${MERGED}"
expect_fail 'explicit target revision is the one checked' "live check: ${MERGED} contains upstream commit ${U1}"

# Allow-list: a GPL line for a non-held commit lets the live check pass it.
git checkout -q -b allow "${MERGED}"
write_lists "${UNRELATED}" "${U1} GPL-3.0-only fixture backport"
git add . && git commit -q -m 'allow-list U1'
run_guard "${REPO}"
expect_pass 'allow-listed non-held commit passes'
# A held commit can never be allow-listed.
write_lists "${U1}" "${U1} GPL-3.0-only fixture backport"
git add . && git commit -q -m 'allow-list a held commit'
run_guard "${REPO}"
expect_fail 'allow-listing a held commit fails' "${U1} is a held commit and cannot be allow-listed" 'offline check:'
# An allow-list line without a GPL licence is rejected.
write_lists "${UNRELATED}" "${U1} fixture backport"
git add . && git commit -q -m 'allow-list line without a licence'
run_guard "${REPO}"
expect_fail 'allow-list line without a GPL licence fails' 'upstream-allowlist.txt: malformed line' "live check: HEAD contains upstream commit ${U1}"
git checkout -q main
git branch -q -D allow merge

# --- List integrity ---------------------------------------------------------
git checkout -q -b lists "${F1}"
printf '# Count: 2\n%s\n' "${U1}" > docs/licence/upstream-past-ceiling.txt
git add . && git commit -q -m 'count mismatch'
run_guard "${REPO}"
expect_fail 'held list count mismatch fails' "states '# Count: 2' but lists 1 commits"
printf '# Count: 1\n%s\n' "${U1:0:12}" > docs/licence/upstream-past-ceiling.txt
git add . && git commit -q -m 'short sha'
run_guard "${REPO}"
expect_fail 'abbreviated SHA in the held list fails' 'upstream-past-ceiling.txt: malformed line'
git rm -q docs/licence/upstream-past-ceiling.txt
git commit -q -m 'no held list'
run_guard "${REPO}"
expect_fail 'missing held list fails' 'upstream-past-ceiling.txt is missing'
git checkout -q main
git branch -q -D lists

# --- (3) Shallow checkout, missing and moved ceiling --------------------------
SHALLOW="${WORK}/shallow"
git clone -q --depth 1 "file://${REPO}" "${SHALLOW}"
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
git add . && git commit -q -m 'marker in a source file'
run_guard "${REPO}"
expect_fail 'marker in a source file fails' 'src/app.ts contains LicenseRef-Blockscout'
git checkout -q -- . && git reset -q --hard "${F1}"
mkdir -p vendor
echo '/* spdx-license-identifier: licenseref-blockscout */' > vendor/lib.js
git add . && git commit -q -m 'lower-case marker in a vendored file'
run_guard "${REPO}"
expect_fail 'lower-case marker in a vendored file fails' 'vendor/lib.js contains LicenseRef-Blockscout'
git reset -q --hard "${F1}"
for path in docs/FORK.md.bak nested/docs/FORK.md scripts/licence-guard/other.sh; do
  mkdir -p "$(dirname "${path}")"
  echo "${MARKER_LINE}" > "${path}"
done
git add . && git commit -q -m 'marker in look-alike paths'
run_guard "${REPO}"
expect_fail 'marker in look-alike paths fails' \
  'docs/FORK.md.bak contains' 'nested/docs/FORK.md contains' 'scripts/licence-guard/other.sh contains'
git reset -q --hard "${F1}"
for path in docs/FORK.md docs/UPSTREAM-PROVENANCE.md scripts/licence-guard/check.sh \
  scripts/licence-guard/check.test.sh scripts/licence-guard/real-fixture.sh; do
  mkdir -p "$(dirname "${path}")"
  echo "${MARKER_LINE}" > "${path}"
done
git add . && git commit -q -m 'marker in the excluded files'
run_guard "${REPO}"
expect_pass 'marker in the guard files and excluded docs passes'
git checkout -q main
git branch -q -D marker

# --- Bad target -------------------------------------------------------------
run_guard "${REPO}" does-not-exist
expect_fail 'unknown target fails' 'target does-not-exist is not a commit'

echo "${passed} passed, ${failed} failed"
[ "${failed}" -eq 0 ]
