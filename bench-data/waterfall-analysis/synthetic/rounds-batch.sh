#!/bin/bash
# worker only: transport batching on/off for main and p1, interleaved
R=$1; OUT=$2; G=/home/user/bench/g1000
sides=("main|/home/user/vite-main|0" "main|/home/user/vite-main|1" "p1|/home/user/vite|0" "p1|/home/user/vite|1")
for r in $(seq 1 $R); do for i in 0 1 2 3; do
  IFS='|' read name dir b <<< "${sides[$(( (i + r) % 4 ))]}"
  for e in entry m0,m1,m2; do
    res=$(BATCH=$b node run2.mjs $dir/packages/vite $G worker $e) || res='{"error":true}'
    echo "{\"round\":$r,\"side\":\"$name$([ $b = 1 ] && echo -batch)\",${res:1}" >> $OUT
  done
done; done
