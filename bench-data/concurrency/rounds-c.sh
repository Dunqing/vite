#!/bin/bash
R=$1; G=$2; OUT=$3
variants=("main|/home/user/vite-base/packages/vite" "c4|/tmp/claude-0/vc/c4" "c8|/tmp/claude-0/vc/c8" "c16|/tmp/claude-0/vc/c16" "c32|/tmp/claude-0/vc/c32" "c64|/tmp/claude-0/vc/c64" "cinf|/tmp/claude-0/vc/c100000")
n=${#variants[@]}
for r in $(seq 1 $R); do
  for i in $(seq 0 $((n-1))); do
    v=${variants[$(( (i + r) % n ))]}
    IFS='|' read name dir <<< "$v"
    for kind in inproc worker; do
      res=$(node run.mjs $dir $G $kind on) || res='{"error":true}'
      echo "{\"round\":$r,\"variant\":\"$name\",${res:1}" >> $OUT
    done
  done
done
