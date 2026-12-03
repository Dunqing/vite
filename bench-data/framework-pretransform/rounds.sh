#!/bin/bash
# rounds.sh <appDir> <userConfig> <outdir> <first> <last> <port> <page>...
APP=$1; CFG=$2; OUT=$3; A=$4; Z=$5; PORT=$6; shift 6; PAGES=("$@")
SIDES=(off off2 on)
mkdir -p $OUT
for ((r=A; r<=Z; r++)); do for k in 0 1 2; do s=${SIDES[$(( (r + k) % 3 ))]}
  for p in "${PAGES[@]}"; do
    node /home/user/bench/gen/run-one.mjs $APP $CFG $s $p $OUT $r $PORT >> $OUT/results.jsonl || echo "{\"round\":$r,\"side\":\"$s\",\"page\":\"$p\",\"error\":true}" >> $OUT/results.jsonl
  done
done; done
