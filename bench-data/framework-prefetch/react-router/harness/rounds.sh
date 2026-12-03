#!/bin/bash
# usage: rounds.sh <outdir> <first_round> <last_round>; Node 24. Sides rotated per round; resumable.
set -euo pipefail
H=$(cd "$(dirname "$0")" && pwd -P)
ROOT=${BENCH_ROOT:-/home/user/bench}
OUT=$1; mkdir -p "$OUT"
export SESSION_SECRET=bench SOURCE_REPO=remix-run/react-router LOCAL_REPO_RELATIVE_PATH=../react-router BENCH_OFFLINE=1
trap '"$H/link.sh" orig' EXIT
trap 'exit 130' INT
trap 'exit 143' TERM
SIDES=(M M2 MP P PP)
PAGES=(/ /local/home)
done_tags=$( [ -e "$OUT/results.jsonl" ] && node -e 'for (const l of require("fs").readFileSync(process.argv[1],"utf8").trim().split("\n")) { const r = JSON.parse(l); console.log(`${r.round}|${r.side}|${r.page}`) }' "$OUT/results.jsonl" || true)
for ((r=$2; r<=$3; r++)); do
  printf 'Round %d: %s\n' "$r" "$(date -u '+%FT%TZ')"
  for ((k=0; k<${#SIDES[@]}; k++)); do
    s=${SIDES[$(( (r + k + ${#SIDES[@]} - 1) % ${#SIDES[@]} ))]}
    case $s in MP|PP) export BENCH_PT=1;; *) export BENCH_PT=0;; esac
    case $s in MP) b=M;; PP) b=P;; *) b=$s;; esac
    export BENCH_CACHE_DIR=node_modules/.vite-$b
    linked=0
    for p in "${PAGES[@]}"; do
      if grep -qxF "$r|$s|$p" <<< "$done_tags"; then continue; fi
      [ $linked = 1 ] || { "$H/link.sh" "$s"; linked=1; }
      if ! node "$H/run-one.mjs" "$ROOT/app" vite.config.ts "$s" "$p" "$OUT" "$r" 5199 >> "$OUT/results.jsonl"; then
        printf '{"round":%d,"side":"%s","page":"%s","error":true}\n' "$r" "$s" "$p" >> "$OUT/results.jsonl"
      fi
    done
  done
done
