#!/bin/bash
# usage: rounds.sh <outdir> <first_round> <last_round>; Node 24. Env: BENCH_DELAY_MS (optional).
# Sides rotate per round; round 1 begins with M. Resumable: samples already in results.jsonl are skipped.
set -euo pipefail
HARNESS=$(cd "$(dirname "$0")" && pwd -P)
BENCH=${BENCH_ROOT:-/home/user/bench}
APP="$BENCH/app"
OUT=$1
mkdir -p "$OUT"
case "$(node -v)" in v24.*) ;; *) exit 1;; esac
export BENCH_RETRY_UNAVAILABLE=1
trap '"$HARNESS/link.sh" orig' EXIT
trap 'exit 130' INT
trap 'exit 143' TERM
SIDES=(M M2 MP P PP)
PAGES=(/ /concepts/signals)
done_tags=$( [ -e "$OUT/results.jsonl" ] && node -e 'for (const l of require("fs").readFileSync(process.argv[1],"utf8").trim().split("\n")) { const r = JSON.parse(l); console.log(`${r.round}|${r.side}|${r.page}`) }' "$OUT/results.jsonl" || true)
for ((r=$2; r<=$3; r++)); do
  printf 'Round %d: %s\n' "$r" "$(date -u '+%FT%TZ')"
  for ((k=0; k<${#SIDES[@]}; k++)); do
    s=${SIDES[$(( (r + k + ${#SIDES[@]} - 1) % ${#SIDES[@]} ))]}
    case $s in MP) b=M;; PP) b=P;; *) b=$s;; esac
    linked=0
    for p in "${PAGES[@]}"; do
      if grep -qxF "$r|$s|$p" <<< "$done_tags"; then continue; fi
      [ $linked = 1 ] || { "$HARNESS/link.sh" "$s"; linked=1; }
      if ! BENCH_EXPECT_VITE="$BENCH/vite-$b/packages/vite" node "$HARNESS/run-one.mjs" "$APP" vite.config.ts "$s" "$p" "$OUT" "$r" 5199 >> "$OUT/results.jsonl"; then
        printf '{"round":%d,"side":"%s","page":"%s","error":true}\n' "$r" "$s" "$p" >> "$OUT/results.jsonl"
      fi
    done
  done
done
