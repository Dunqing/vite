#!/bin/bash
# rounds-sides.sh <outdir> <first> <last> <port> <sides, comma-separated> <page>...: like rounds.sh with a side list
OUT=$1; A=$2; Z=$3; PORT=$4; IFS=, read -ra SIDES <<< "$5"; shift 5; PAGES=("$@")
N=${#SIDES[@]}
mkdir -p $OUT
for ((r=A; r<=Z; r++)); do for ((k=0; k<N; k++)); do s=${SIDES[$(( (r + k) % N ))]}
  for p in "${PAGES[@]}"; do
    if v=$(/home/user/bench/final/link.sh $s 2>>$OUT/link-errors.log); then
      BENCH_VERIFY="$v" BENCH_CACHE_PER_SIDE=1 CLOUDFLARE_VITE_FORCE_LOCAL=true node /home/user/bench/final/run-one.mjs /home/user/bench/app vite.config.ts $s $p $OUT $r $PORT >> $OUT/results.jsonl || echo "{\"round\":$r,\"side\":\"$s\",\"page\":\"$p\",\"error\":true}" >> $OUT/results.jsonl
    else
      echo "{\"round\":$r,\"side\":\"$s\",\"page\":\"$p\",\"error\":\"link\"}" >> $OUT/results.jsonl
    fi
  done
done; done
