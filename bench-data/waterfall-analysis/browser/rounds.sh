#!/bin/bash
# rounds.sh <rounds> <out.jsonl>: browser cold load, main vs main2 vs p1, pre-transform on/off
R=$1; OUT=$2; G=/home/user/bench/gbrowser
sides=("main|/home/user/vite-main" "main2|/home/user/vite-main2" "p1|/home/user/vite")
for r in $(seq 1 $R); do for i in 0 1 2; do
  IFS='|' read name dir <<< "${sides[$(( (i + r) % 3 ))]}"
  for pre in off on; do
    res=$(node /home/user/bench/browser/rec.cjs $dir/packages/vite $G $pre 2>/dev/null) || res='{"error":true}'
    echo "{\"round\":$r,\"side\":\"$name\",${res:1}" >> $OUT
  done
done; done
