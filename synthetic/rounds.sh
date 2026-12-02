#!/bin/bash
# interleaved rounds, rotating variant order each round
# usage: rounds.sh <rounds> <graph> <out.jsonl>
R=$1; G=$2; OUT=$3
BASE=/home/user/vite-base/packages/vite; PATCH=/home/user/vite/packages/vite
variants=("base|$BASE|on" "patched|$PATCH|on" "patched-off|$PATCH|off" "base-AA|$BASE|on")
for r in $(seq 1 $R); do
  for i in 0 1 2 3; do
    v=${variants[$(( (i + r) % 4 ))]}
    IFS='|' read name dir pf <<< "$v"
    for kind in inproc worker; do
      res=$(node run.mjs $dir $G $kind $pf) || res='{"error":true}'
      echo "{\"round\":$r,\"variant\":\"$name\",${res:1}" >> $OUT
    done
  done
done
