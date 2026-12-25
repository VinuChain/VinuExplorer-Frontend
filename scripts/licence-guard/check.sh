#!/usr/bin/env bash
# Licence guard (docs/FORK.md, "Licence and upstream").
#
# Usage: scripts/licence-guard/check.sh [<target-rev>]   (default: HEAD)
#
# Run it in a full-history clone after the upstream commit graph has been fetched
# into refs/upstream/* (see .github/workflows/licence-guard.yml). It fails (exit 1)
# when any of these holds, and reports every failure it finds, not just the first:
#
#   1. the repository is shallow, or has a grafts file: both hide real parents.
#      Replace refs are ignored;
#   2. refs/upstream/tags/v2.7.1 is missing or is not the pinned ceiling commit, or
#      refs/upstream/heads/main is missing;
#   3. the marker LicenseRef-Blockscout appears in the path or the text of any
#      tracked file of the target tree outside the exclusion list below (matched
#      case-insensitively, binary files included; not in UTF-16 text, symlink
#      targets or Git LFS content);
#   4. the target tree has a gitlink (submodule entry): the history checks below
#      cannot see the commit a gitlink points at;
#   5. offline check: the target contains a commit listed in
#      docs/licence/upstream-past-ceiling.txt;
#   6. live check: the target contains an upstream commit (any commit reachable
#      from refs/upstream/*) that is not an ancestor of the ceiling and is not
#      listed in docs/licence/upstream-allowlist.txt.
#
# Any command it relies on that fails, or returns an implausible result (a target
# history without the target, no upstream commits past the ceiling), is a failure
# too, never an empty set that passes. It cannot tell that refs/upstream/* is out of
# date: fetch again before a local run.
#
# The two lists are read from the target commit itself, so a change to them is
# reviewed in the same PR that relies on it. LICENCE_GUARD_CEILING_SHA overrides
# the pinned ceiling commit; only the guard's own tests set it.
#
# Kept to bash 3.2 (the macOS default): no namerefs, no empty-array expansions.
set -uo pipefail
export LC_ALL=C
export GIT_NO_REPLACE_OBJECTS=1
# Git's own test switch would override core.commitGraph=false below.
export GIT_TEST_COMMIT_GRAPH=0

# An empty argument is an error, not HEAD: it is usually an unset variable.
TARGET="${1-HEAD}"
CEILING_REF=refs/upstream/tags/v2.7.1
UPSTREAM_MAIN=refs/upstream/heads/main
PINNED_CEILING_SHA=2cb133d4ffc123537576b712e6617d411e0047f9
CEILING_SHA="${LICENCE_GUARD_CEILING_SHA:-${PINNED_CEILING_SHA}}"
HELD_LIST=docs/licence/upstream-past-ceiling.txt
ALLOW_LIST=docs/licence/upstream-allowlist.txt
MARKER=LicenseRef-Blockscout
# A held-list line is a bare SHA. An allow-list line is "<sha> <licence> <reason>",
# where the licence is an SPDX id that a GPL-3.0 project can include.
HELD_LINE='^[0-9a-f]{40}$'
ALLOW_LINE='^[0-9a-f]{40}[[:space:]]+GPL-(2\.0-or-later|3\.0-only|3\.0-or-later)[[:space:]]+[^[:space:]]'
# A compound SPDX expression ("GPL-3.0-only AND ...") is not one of those licences.
ALLOW_COMPOUND='^[0-9a-f]{40}[[:space:]]+[^[:space:]]+[[:space:]]+([Aa][Nn][Dd]|[Oo][Rr]|[Ww][Ii][Tt][Hh])([[:space:]]|$)'
# The only paths allowed to name the marker: the guard itself, its tests and the
# two licence documents. Exact paths from the repository root, no globs.
MARKER_EXCLUSIONS=(
  docs/FORK.md
  docs/UPSTREAM-PROVENANCE.md
  scripts/licence-guard/check.sh
  scripts/licence-guard/check.test.sh
  scripts/licence-guard/real-fixture.sh
)

failures=0
# Prints a GitHub error annotation. Escapes the message as workflow commands need,
# so a path with a newline can neither split it nor start another command.
fail() {
  local message="$*"
  message="${message//'%'/%25}"
  message="${message//$'\r'/%0D}"
  message="${message//$'\n'/%0A}"
  echo "::error title=Licence guard::${message}"
  failures=$((failures + 1))
}
finish() {
  if [ "${failures}" -gt 0 ]; then
    echo "Licence guard: ${failures} failure(s)."
    exit 1
  fi
  echo "Licence guard: passed."
  exit 0
}
# Read parents from the commits themselves, not from a commit-graph cache file.
git() { command git -c core.commitGraph=false "$@"; }

# Paths below are from the repository root, wherever the guard is started.
if TOP=$(git rev-parse --show-toplevel 2>/dev/null) && [ -n "${TOP}" ]; then
  cd "${TOP}" || exit 1
fi
WORK=$(mktemp -d) || exit 1
trap 'rm -rf "${WORK}"' EXIT

# sort_into <in> <out> and compare <comm options> <a> <b> <out>: a failed sort or
# comm must not read as "nothing found".
sort_into() {
  if ! sort -u "$1" > "$2"; then fail "sort failed: the results below are incomplete"; fi
}
compare() {
  if ! comm "$1" "$2" "$3" > "$4"; then fail "comm failed: the results below are incomplete"; fi
}

if ! TARGET_SHA=$(git rev-parse --verify --quiet "${TARGET}^{commit}"); then
  fail "target '${TARGET}' is not a commit"
  finish
fi
echo "Licence guard on ${TARGET} (${TARGET_SHA}), ceiling ${CEILING_REF} = ${CEILING_SHA}"
if [ "${CEILING_SHA}" != "${PINNED_CEILING_SHA}" ]; then
  echo "::warning title=Licence guard::LICENCE_GUARD_CEILING_SHA overrides the pinned ceiling ${PINNED_CEILING_SHA}; only the guard's tests may do this"
fi

# 1. Full, unaltered history.
SHALLOW=$(git rev-parse --is-shallow-repository)
if [ "${SHALLOW}" != false ]; then
  fail "shallow repository (git rev-parse --is-shallow-repository printed '${SHALLOW}'): check out with fetch-depth: 0"
fi
if [ -n "${GIT_GRAFT_FILE:-}" ]; then
  fail "GIT_GRAFT_FILE is set: grafts can hide a commit's real parents"
  unset GIT_GRAFT_FILE
fi
if ! GRAFTS=$(git rev-parse --git-path info/grafts); then
  fail "cannot locate the grafts file"
elif [ -s "${GRAFTS}" ]; then
  fail "${GRAFTS} exists: grafts can hide a commit's real parents"
fi

# 2. Pinned ceiling, and upstream main: without it the live check misses most commits.
CEILING_OK=false
if ! ACTUAL_CEILING=$(git rev-parse --verify --quiet "${CEILING_REF}^{commit}"); then
  fail "${CEILING_REF} is missing: fetch the upstream commit graph first"
elif [ "${ACTUAL_CEILING}" != "${CEILING_SHA}" ]; then
  fail "${CEILING_REF} is ${ACTUAL_CEILING}, expected ${CEILING_SHA}"
else
  CEILING_OK=true
fi
if ! git rev-parse --verify --quiet "${UPSTREAM_MAIN}^{commit}" > /dev/null; then
  fail "${UPSTREAM_MAIN} is missing: the upstream fetch is missing or incomplete"
fi

# 3. Marker scan over the target tree. NUL-separated, so no path can pose as another.
git grep -z -l --no-color -i -F -e "${MARKER}" "${TARGET_SHA}" -- . > "${WORK}/marker"
status=$?
if [ "${status}" -eq 0 ]; then
  if [ ! -s "${WORK}/marker" ]; then fail "git grep reported a match but listed no file"; fi
  while IFS= read -r -d '' hit; do
    path="${hit#"${TARGET_SHA}":}"
    if [ "${path}" = "${hit}" ]; then
      fail "unexpected git grep output: ${hit}"
      continue
    fi
    excluded=false
    for allowed in "${MARKER_EXCLUSIONS[@]}"; do
      if [ "${path}" = "${allowed}" ]; then excluded=true; fi
    done
    if [ "${excluded}" = false ]; then
      fail "${path} contains ${MARKER}"
    fi
  done < "${WORK}/marker"
elif [ "${status}" -ne 1 ]; then
  fail "git grep failed with status ${status}"
fi

# 3 (paths) and 4. Entries are "<mode> <type> <sha>TAB<path>"; a gitlink is
# "160000 commit". nocasematch is limited to this loop.
if git ls-tree -r -z "${TARGET_SHA}" > "${WORK}/tree"; then
  shopt -s nocasematch
  while IFS= read -r -d '' entry; do
    case "${entry#*$'\t'}" in
      *"${MARKER}"*) fail "the path ${entry#*$'\t'} names ${MARKER}" ;;
    esac
    case "${entry}" in
      '160000 commit '*)
        fail "${entry#*$'\t'} is a gitlink (submodule) to ${entry:14:40}: the guard cannot check the history it points at"
        ;;
    esac
  done < "${WORK}/tree"
  shopt -u nocasematch
else
  fail "git ls-tree ${TARGET_SHA} failed"
fi

# read_list <file> <line pattern> <out> [<refused pattern>]: writes the SHAs of a list file in the
# target tree to <out>, one per line. Blank lines and lines starting with # are
# skipped, after dropping a trailing CR. Any other line must match the pattern,
# which starts with a full SHA, and must not match the refused pattern. The raw file
# stays in ${WORK}/list.
read_list() {
  local file="$1" pattern="$2" out="$3" refused="${4:-}" line
  : > "${out}"
  if ! git cat-file blob "${TARGET_SHA}:${file}" > "${WORK}/list" 2>/dev/null; then
    fail "${file} is missing from ${TARGET}"
    return 1
  fi
  while IFS= read -r line || [ -n "${line}" ]; do
    line="${line%$'\r'}"
    case "${line}" in '' | '#'*) continue ;; esac
    if [[ ! "${line}" =~ ${pattern} ]]; then
      fail "${file}: malformed line: ${line}"
      continue
    fi
    if [ -n "${refused}" ] && [[ "${line}" =~ ${refused} ]]; then
      fail "${file}: compound licence expression: ${line}"
      continue
    fi
    if ! printf '%s\n' "${line:0:40}" >> "${out}"; then fail "cannot record ${line:0:40} from ${file}"; fi
  done < "${WORK}/list"
}

# The target's full history, checked for plausibility.
if ! git rev-list "${TARGET_SHA}" > "${WORK}/target.unsorted"; then
  fail "git rev-list ${TARGET} failed: the target history is incomplete"
fi
sort_into "${WORK}/target.unsorted" "${WORK}/target"
if ! grep -qx "${TARGET_SHA}" "${WORK}/target"; then
  fail "git rev-list ${TARGET} did not list the target itself"
fi

# 5. Offline check against the recorded held commits.
if read_list "${HELD_LIST}" "${HELD_LINE}" "${WORK}/held.unsorted"; then
  STATED=$(tr -d '\r' < "${WORK}/list" | sed -n 's/^# Count: \([0-9][0-9]*\)$/\1/p')
  LISTED=$(($(wc -l < "${WORK}/held.unsorted")))
  if [ "${LISTED}" -eq 0 ]; then
    fail "${HELD_LIST} lists no commits"
  elif [ "${STATED}" != "${LISTED}" ]; then
    fail "${HELD_LIST} states '# Count: ${STATED}' but lists ${LISTED} commits"
  fi
  sort_into "${WORK}/held.unsorted" "${WORK}/held"
  if [ "$(($(wc -l < "${WORK}/held")))" -ne "${LISTED}" ]; then
    fail "${HELD_LIST} lists a commit more than once"
  fi
  compare -12 "${WORK}/held" "${WORK}/target" "${WORK}/held.found"
  while IFS= read -r sha; do
    fail "offline check: ${TARGET} contains held upstream commit ${sha} (listed in ${HELD_LIST})"
  done < "${WORK}/held.found"
else
  : > "${WORK}/held"
fi

# 6. Live check against the fetched upstream graph.
read_list "${ALLOW_LIST}" "${ALLOW_LINE}" "${WORK}/allowed.unsorted" "${ALLOW_COMPOUND}"
sort_into "${WORK}/allowed.unsorted" "${WORK}/allowed"
compare -12 "${WORK}/allowed" "${WORK}/held" "${WORK}/allowed.held"
while IFS= read -r sha; do
  fail "${ALLOW_LIST}: ${sha} is a held commit and cannot be allow-listed"
done < "${WORK}/allowed.held"
if [ "${CEILING_OK}" = true ]; then
  if ! git rev-list --glob='refs/upstream/*' "^${CEILING_REF}" > "${WORK}/upstream.unsorted"; then
    fail "git rev-list of refs/upstream/* failed: the upstream graph is incomplete"
  fi
  sort_into "${WORK}/upstream.unsorted" "${WORK}/upstream"
  if [ ! -s "${WORK}/upstream" ]; then
    fail "no upstream commits past the ceiling were found under refs/upstream/*: the upstream fetch is missing or incomplete"
  fi
  compare -12 "${WORK}/target" "${WORK}/upstream" "${WORK}/past"
  compare -12 "${WORK}/past" "${WORK}/allowed" "${WORK}/past.allowed"
  while IFS= read -r sha; do
    echo "live check: ${sha} is past the ceiling but allow-listed in ${ALLOW_LIST}"
  done < "${WORK}/past.allowed"
  compare -23 "${WORK}/past" "${WORK}/allowed" "${WORK}/past.refused"
  while IFS= read -r sha; do
    fail "live check: ${TARGET} contains upstream commit ${sha}, which is not an ancestor of ${CEILING_REF}"
  done < "${WORK}/past.refused"
  if [ -s "${WORK}/past.refused" ]; then
    echo "If these are this fork's own commits, which upstream has since merged, see docs/FORK.md, \"Licence guard\"."
  fi
else
  fail "live check skipped: the ceiling ref is not usable"
fi

finish
