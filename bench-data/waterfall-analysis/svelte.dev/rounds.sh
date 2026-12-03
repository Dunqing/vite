#!/bin/bash
# usage: rounds.sh <outdir> <first_round> <last_round>; run with Node 24.
set -euo pipefail
HARNESS=$(cd "$(dirname "$0")" && pwd -P)
OUT=$1
mkdir -p "$OUT/logs" "$OUT/html" "$OUT/rss"
export BENCH_APP="$HARNESS/../app/apps/svelte.dev"
case "$(node -v)" in v24.*) ;; *) exit 1;; esac
cp "$HARNESS/bench.config.ts" "$BENCH_APP/bench.config.ts"
trap '"$HARNESS/link.sh" orig' EXIT
trap 'exit 130' INT
trap 'exit 143' TERM
SIDES=(M M2 MP E B P)
PAGES=(/ /tutorial/svelte/welcome-to-svelte)
# Resume: skip samples already recorded.
done_tags=$( [ -e "$OUT/results.jsonl" ] && node -e 'for (const l of require("fs").readFileSync(process.argv[1],"utf8").trim().split("\n")) { const r = JSON.parse(l); console.log(`${r.round}|${r.side}|${r.page}|${r.cache}`) }' "$OUT/results.jsonl" || true)
for ((r=$2; r<=$3; r++)); do
  printf 'Round %d: %s\n' "$r" "$(date -u '+%FT%TZ')"
  for ((k=0; k<${#SIDES[@]}; k++)); do
    # Round 1 begins with M; round 0 is the discarded warm-up.
    s=${SIDES[$(( (r + k + ${#SIDES[@]} - 1) % ${#SIDES[@]} ))]}
    linked=0
    for p in "${PAGES[@]}"; do
      for c in fresh kept; do
        if grep -qxF "$r|$s|$p|$c" <<< "$done_tags"; then continue; fi
        [ $linked = 1 ] || { "$HARNESS/link.sh" "$s"; linked=1; }
        if ! node "$HARNESS/run-one.mjs" "$s" "$p" "$c" "$OUT" "$r" >> "$OUT/results.jsonl"; then
          printf '{"round":%d,"side":"%s","page":"%s","cache":"%s","error":true}\n' "$r" "$s" "$p" "$c" >> "$OUT/results.jsonl"
        fi
      done
    done
  done
done
