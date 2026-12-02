#!/bin/bash
R=$1; G=$2; OUT=$3
variants=("main-342ad04|/home/user/vite-base/packages/vite" "prev-69a00a8|/home/user/vite-prev/packages/vite" "new-bb7b803|/home/user/vite/packages/vite")
for r in $(seq 1 $R); do
  for i in 0 1 2; do
    v=${variants[$(( (i + r) % 3 ))]}
    IFS='|' read name dir <<< "$v"
    for kind in inproc worker; do
      res=$(node run.mjs $dir $G $kind on) || res='{"error":true}'
      echo "{\"round\":$r,\"variant\":\"$name\",${res:1}" >> $OUT
    done
  done
done
