#!/bin/bash
# diag-run.sh <side> <page> <tag> [extra env...]: one sample with the diagnostic wrapper and CPU sampling
S=$1; PG=$2; TAG=$3; shift 3
O=/home/user/bench/inv/out-$TAG; mkdir -p $O
/home/user/bench/gen/cpu-sample.sh > $O/cpu.txt & CPID=$!
v=$(/home/user/bench/gen/link.sh $S) || exit 1
env "$@" BENCH_DIAG=$O/diag.jsonl BENCH_VERIFY="$v" BENCH_CACHE_PER_SIDE=1 CLOUDFLARE_VITE_FORCE_LOCAL=true node /home/user/bench/inv/run-one.mjs /home/user/bench/app vite.config.ts $S $PG $O 0 5199 > $O/result.json
kill $CPID; /home/user/bench/gen/link.sh orig >/dev/null
cut -c1-220 $O/result.json
