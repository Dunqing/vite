#!/bin/bash
# Interleaved rounds: per round, sides rotate (A = main, A2 = second build of
# main, B = bb7b803, C = the fix); per side, each page gets a server with the
# dep cache removed (fresh) and one with it kept. One `vite dev` per measurement.
# usage: rounds.sh <outdir> <first_round> <last_round>
set -u
OUT=$1; mkdir -p $OUT/logs $OUT/html
export PATH=/home/user/apps/svelte.dev/node_modules/.pnpm/node@runtime+24.23.0/node_modules/node/bin:$PATH
cd /home/user/apps/svelte.dev/apps/svelte.dev
SIDES=(A B A2 C)
PAGES=(/ /tutorial/svelte/welcome-to-svelte)
for r in $(seq $2 $3); do
  for k in 0 1 2 3; do
    s=${SIDES[$(( (r + k) % 4 ))]}
    /home/user/bench/link.sh $s
    for p in "${PAGES[@]}"; do
      for c in fresh kept; do
        node /home/user/bench/run-one.mjs $s $p $c $OUT $r >> $OUT/results.jsonl || echo "{\"round\":$r,\"side\":\"$s\",\"page\":\"$p\",\"cache\":\"$c\",\"error\":true}" >> $OUT/results.jsonl
      done
    done
  done
done
/home/user/bench/link.sh orig
