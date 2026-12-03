#!/bin/bash
# rounds.sh <outdir> <first> <last> <page>...
OUT=$1; A=$2; Z=$3; shift 3; PAGES=("$@")
SIDES=(M M2 MP P PP); H=/home/user/fp/h; APP=/home/user/withastro/docs
mkdir -p $OUT
for ((r=A; r<=Z; r++)); do for k in 0 1 2 3 4; do s=${SIDES[$(( (r + k) % 5 ))]}
  $H/link.sh $s 2>>$OUT/link.log || { echo "link failed $s"; exit 1; }
  case $s in MP|PP) pt=1;; *) pt=0;; esac
  for p in "${PAGES[@]}"; do
    if pgrep -f 'astro.mjs dev' >/dev/null; then echo "stray astro dev before r$r $s $p" >> $OUT/link.log; pkill -9 -f 'astro.mjs dev'; sleep 2; fi
    BENCH_CACHE_DIR=node_modules/.vite-bench-$s BENCH_KIND=astro BENCH_PT=$pt /opt/node24/bin/node $H/run-one.mjs $APP astro.config.ts $s $p $OUT $r 5199 >> $OUT/results.jsonl || echo "{\"round\":$r,\"side\":\"$s\",\"page\":\"$p\",\"error\":true}" >> $OUT/results.jsonl
  done
done; done
$H/link.sh orig
