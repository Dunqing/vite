#!/bin/bash
# rounds-syn.sh <rounds> <out.jsonl>; sides rotated per round
R=$1; OUT=$2; G=/home/user/bench/g1000
sides=("main|/home/user/vite-main|0" "main2|/home/user/vite-main2|0" "mainpre|/home/user/vite-main|1" "b80|/home/user/vite-b80|0" "p1|/home/user/vite|0" "p1pre|/home/user/vite|1")
n=${#sides[@]}
for r in $(seq 1 $R); do
  for i in $(seq 0 $((n-1))); do
    IFS='|' read name dir pre <<< "${sides[$(( (i + r) % n ))]}"
    for cfg in "inproc entry" "worker entry" "inproc m0,m1,m2" "worker m0,m1,m2"; do
      set -- $cfg
      res=$(PRE=$pre node run2.mjs $dir/packages/vite $G $1 $2) || res='{"error":true}'
      echo "{\"round\":$r,\"side\":\"$name\",${res:1}" >> $OUT
    done
  done
done
