#!/bin/bash
# 5 rounds of M, U (7dff772, uncapped), P (435ab59), rotated; page /, kept dep cache
export PATH=/home/user/bench/node24/bin:$PATH
mkdir -p /home/user/bench/wf/runs5
SIDES=(M U P)
for r in 1 2 3 4 5; do for k in 0 1 2; do s=${SIDES[$(( (r + k) % 3 ))]}
  bash /home/user/bench/harness/link.sh $s >/dev/null 2>&1 || { echo "link $s failed"; exit 1; }
  BENCH_PT=0 node /home/user/bench/wf/rec.mjs $s / /home/user/bench/wf/runs5/$s-$r.json
done; done
bash /home/user/bench/harness/link.sh orig
