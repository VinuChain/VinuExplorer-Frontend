#!/usr/bin/env bash
# Licence guard (docs/FORK.md, "Licence and upstream").
#
# Usage: scripts/licence-guard/check.sh [<target-rev>]   (default: HEAD)
#
# Run it in a full-history clone after the upstream commit graph has been fetched
# into refs/upstream/* (see .github/workflows/licence-guard.yml). It fails (exit 1)
# when any of these holds, and reports every failure it finds, not just the first:
#
#   1. the repository is shallow;
#   2. refs/upstream/tags/v2.7.1 is missing or is not the pinned ceiling commit;
#   3. the marker LicenseRef-Blockscout appears in any tracked path of the target
#      tree outside the exclusion list below (matched case-insensitively, binary
#      files included);
#   4. live check: the target contains an upstream commit (any commit under
#      refs/upstream/*) that is not an ancestor of the ceiling and is not listed in
#      docs/licence/upstream-allowlist.txt;
#   5. offline check: the target contains a commit listed in
#      docs/licence/upstream-past-ceiling.txt.
#
# The two lists are read from the target commit itself, so a change to them is
# reviewed in the same PR that relies on it. LICENCE_GUARD_CEILING_SHA overrides
# the pinned ceiling commit; only the guard's own tests set it.
set -uo pipefail
export LC_ALL=C

TARGET="${1:-HEAD}"
CEILING_REF=refs/upstream/tags/v2.7.1
CEILING_SHA="${LICENCE_GUARD_CEILING_SHA:-2cb133d4ffc123537576b712e6617d411e0047f9}"
HELD_LIST=docs/licence/upstream-past-ceiling.txt
ALLOW_LIST=docs/licence/upstream-allowlist.txt
MARKER=LicenseRef-Blockscout
# A held-list line is a bare SHA; an allow-list line is "<sha> <GPL-* SPDX id> <reason>".
HELD_LINE='^[0-9a-f]{40}$'
ALLOW_LINE='^[0-9a-f]{40}[[:space:]]+GPL-[0-9A-Za-z.+-]+[[:space:]]+[^[:space:]]'
# The only paths allowed to name the marker: the guard itself, its tests and the
# two licence documents. Exact paths, no globs.
MARKER_EXCLUSIONS=(
  docs/FORK.md
  docs/UPSTREAM-PROVENANCE.md
  scripts/licence-guard/check.sh
  scripts/licence-guard/check.test.sh
  scripts/licence-guard/real-fixture.sh
)

failures=0
fail() {
  echo "::error title=Licence guard::$*"
  failures=$((failures + 1))
}

if ! TARGET_SHA=$(git rev-parse --verify --quiet "${TARGET}^{commit}"); then
  fail "target ${TARGET} is not a commit"
  echo "Licence guard: ${failures} failure(s)."
  exit 1
fi
echo "Licence guard on ${TARGET} (${TARGET_SHA}), ceiling ${CEILING_REF} = ${CEILING_SHA}"

# 1. Full history.
SHALLOW=$(git rev-parse --is-shallow-repository)
if [ "${SHALLOW}" != false ]; then
  fail "shallow repository (git rev-parse --is-shallow-repository printed '${SHALLOW}'): check out with fetch-depth: 0"
fi

# 2. Pinned ceiling.
CEILING_OK=false
if ! ACTUAL_CEILING=$(git rev-parse --verify --quiet "${CEILING_REF}^{commit}"); then
  fail "${CEILING_REF} is missing: fetch the upstream commit graph first"
elif [ "${ACTUAL_CEILING}" != "${CEILING_SHA}" ]; then
  fail "${CEILING_REF} is ${ACTUAL_CEILING}, expected ${CEILING_SHA}"
else
  CEILING_OK=true
fi

# 3. Marker scan over the target tree.
if MARKER_HITS=$(git grep -l -i -F -e "${MARKER}" "${TARGET_SHA}" -- .); then
  while IFS= read -r hit; do
    path="${hit#"${TARGET_SHA}":}"
    excluded=false
    for allowed in "${MARKER_EXCLUSIONS[@]}"; do
      if [ "${path}" = "${allowed}" ]; then excluded=true; fi
    done
    if [ "${excluded}" = false ]; then
      fail "${path} contains ${MARKER}"
    fi
  done <<< "${MARKER_HITS}"
else
  status=$?
  if [ "${status}" -ne 1 ]; then fail "git grep failed with status ${status}"; fi
fi

# Reads SHA lines from a list file in the target tree into the named array.
# Blank lines and lines starting with # are skipped. Every other line must match
# the given pattern, which starts with a full 40-hex commit SHA.
read_list() {
  local file="$1" name="$2" pattern="$3" content line
  local -n out="${name}"
  out=()
  if ! content=$(git show "${TARGET_SHA}:${file}" 2>/dev/null); then
    fail "${file} is missing from ${TARGET}"
    return 1
  fi
  while IFS= read -r line; do
    line="${line%$'\r'}"
    case "${line}" in '' | '#'*) continue ;; esac
    if [[ ! "${line}" =~ ${pattern} ]]; then
      fail "${file}: malformed line: ${line}"
      continue
    fi
    out+=("${line:0:40}")
  done <<< "${content}"
}

TARGET_REVS=$(git rev-list "${TARGET_SHA}" | sort)

# 5. Offline check against the recorded held commits.
HELD=()
if read_list "${HELD_LIST}" HELD "${HELD_LINE}"; then
  STATED=$(git show "${TARGET_SHA}:${HELD_LIST}" | sed -n 's/^# Count: \([0-9][0-9]*\)$/\1/p')
  if [ "${#HELD[@]}" -eq 0 ]; then
    fail "${HELD_LIST} lists no commits"
  elif [ "${STATED}" != "${#HELD[@]}" ]; then
    fail "${HELD_LIST} states '# Count: ${STATED}' but lists ${#HELD[@]} commits"
  fi
  if [ "${#HELD[@]}" -gt 0 ]; then
    while IFS= read -r sha; do
      [ -n "${sha}" ] && fail "offline check: ${TARGET} contains held upstream commit ${sha} (listed in ${HELD_LIST})"
    done < <(comm -12 <(printf '%s\n' "${HELD[@]}" | sort -u) <(printf '%s\n' "${TARGET_REVS}"))
  fi
fi

# 4. Live check against the fetched upstream graph.
ALLOWED=()
if read_list "${ALLOW_LIST}" ALLOWED "${ALLOW_LINE}"; then
  for sha in "${ALLOWED[@]}"; do
    for held in "${HELD[@]}"; do
      if [ "${sha}" = "${held}" ]; then
        fail "${ALLOW_LIST}: ${sha} is a held commit and cannot be allow-listed"
      fi
    done
  done
fi
if [ "${CEILING_OK}" = true ]; then
  PAST_CEILING=$(comm -12 \
    <(git rev-list "${TARGET_SHA}" "^${CEILING_REF}" | sort) \
    <(git rev-list --glob='refs/upstream/*' "^${CEILING_REF}" | sort))
  while IFS= read -r sha; do
    [ -z "${sha}" ] && continue
    listed=false
    for allowed in "${ALLOWED[@]}"; do
      if [ "${sha}" = "${allowed}" ]; then listed=true; fi
    done
    if [ "${listed}" = true ]; then
      echo "live check: ${sha} is past the ceiling but allow-listed in ${ALLOW_LIST}"
    else
      fail "live check: ${TARGET} contains upstream commit ${sha}, which is not an ancestor of ${CEILING_REF}"
    fi
  done <<< "${PAST_CEILING}"
else
  fail "live check skipped: the ceiling ref is not usable"
fi

if [ "${failures}" -gt 0 ]; then
  echo "Licence guard: ${failures} failure(s)."
  exit 1
fi
echo "Licence guard: passed."
