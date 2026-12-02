#!/bin/bash
# usage: rounds.sh <outdir> <first_round> <last_round>; invoke with Node 24.23.0.
set -euo pipefail
HARNESS=$(cd "$(dirname "$0")" && pwd -P)
OUT=$1
mkdir -p "$OUT/logs" "$OUT/html" "$OUT/rss"
export BENCH_APP="$HARNESS/../app/apps/svelte.dev"
[ "$(node -v)" = v24.23.0 ]
[ ! -e "$OUT/results.jsonl" ] || { printf 'Refusing to overwrite samples in %s\n' "$OUT" >&2; exit 1; }
trap '"$HARNESS/link.sh" orig' EXIT
trap 'exit 130' INT
trap 'exit 143' TERM
SIDES=(A A2 B M)
PAGES=(/ /tutorial/svelte/welcome-to-svelte)
for ((r=$2; r<=$3; r++)); do
  [ "$(pmset -g batt | grep -c "'AC Power'")" = 1 ]
  printf 'Round %d: %s\n' "$r" "$(date -u '+%FT%TZ')"
  for ((k=0; k<${#SIDES[@]}; k++)); do
    # Round 1 begins with A; round 0 is the discarded warm-up.
    s=${SIDES[$(( (r + k + ${#SIDES[@]} - 1) % ${#SIDES[@]} ))]}
    "$HARNESS/link.sh" "$s"
    for p in "${PAGES[@]}"; do
      for c in fresh kept; do
        if ! node "$HARNESS/run-one.mjs" "$s" "$p" "$c" "$OUT" "$r" >> "$OUT/results.jsonl"; then
          printf '{"round":%d,"side":"%s","page":"%s","cache":"%s","error":true}\n' "$r" "$s" "$p" "$c" >> "$OUT/results.jsonl"
        fi
      done
    done
  done
done
