#!/bin/bash
# cpu-sample.sh <out>: every 2 s, cumulative CPU seconds of the vite (node) and workerd processes
while true; do
  t=$(date +%s.%N)
  v=$(for p in $(pgrep -f 'vite/bin/vite.js dev'); do awk '{print $14+$15}' /proc/$p/stat 2>/dev/null; done | paste -sd+ | bc)
  w=$(for p in $(pgrep -f workerd); do awk '{print $14+$15}' /proc/$p/stat 2>/dev/null; done | paste -sd+ | bc)
  echo "$t ${v:-0} ${w:-0}"
  sleep 2
done
