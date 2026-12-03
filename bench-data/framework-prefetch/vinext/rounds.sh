#!/bin/bash
# rounds.sh <outdir> <first> <last> <port> <page>...: sides M M2 MP P PP rotated per round,
# fresh dev server per sample; each sample first relinks Vite and swaps the workerd runner.
OUT=$1; A=$2; Z=$3; PORT=$4; shift 4; PAGES=("$@")
SIDES=(M M2 MP P PP)
mkdir -p $OUT
for ((r=A; r<=Z; r++)); do for k in 0 1 2 3 4; do s=${SIDES[$(( (r + k) % 5 ))]}
  for p in "${PAGES[@]}"; do
    if v=$(/home/user/bench/gen/link.sh $s 2>>$OUT/link-errors.log); then
      BENCH_VERIFY="$v" BENCH_CACHE_PER_SIDE=1 CLOUDFLARE_VITE_FORCE_LOCAL=true node /home/user/bench/gen/run-one.mjs /home/user/bench/app vite.config.ts $s $p $OUT $r $PORT >> $OUT/results.jsonl || echo "{\"round\":$r,\"side\":\"$s\",\"page\":\"$p\",\"error\":true}" >> $OUT/results.jsonl
    else
      echo "{\"round\":$r,\"side\":\"$s\",\"page\":\"$p\",\"error\":\"link\"}" >> $OUT/results.jsonl
    fi
  done
done; done
