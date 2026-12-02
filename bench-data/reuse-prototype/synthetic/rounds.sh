#!/bin/bash
# interleaved rounds, rotating side order each round
# usage: rounds.sh <first> <last> <graph> <out.jsonl>
S=/home/user/sides
variants=("main|$S/main" "main-AA|$S/main2" "branch|$S/branch" "proto|$S/proto")
for r in $(seq $1 $2); do
  for i in 0 1 2 3; do
    v=${variants[$(( (i + r) % 4 ))]}
    IFS='|' read name dir <<< "$v"
    for kind in inproc worker; do
      res=$(node run.mjs $dir $3 $kind on) || res='{"error":true}'
      echo "{\"round\":$r,\"variant\":\"$name\",${res:1}" >> $4
    done
  done
done
