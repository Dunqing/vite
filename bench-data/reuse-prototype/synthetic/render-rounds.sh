#!/bin/bash
# usage: render-rounds.sh <first> <last> <graph> <renders> <out.jsonl>
S=/home/user/sides
variants=("main|$S/main" "main-AA|$S/main2" "branch|$S/branch" "proto|$S/proto")
for r in $(seq $1 $2); do
  for i in 0 1 2 3; do
    v=${variants[$(( (i + r) % 4 ))]}
    IFS='|' read name dir <<< "$v"
    for mode in fresh long; do
      res=$(node render.mjs $dir $3 $mode $4) || res='{"error":true}'
      echo "{\"round\":$r,\"variant\":\"$name\",${res:1}" >> $5
    done
  done
done
