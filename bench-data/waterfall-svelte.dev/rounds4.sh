#!/bin/bash
# 5 rounds of M, P, PP (rotated) on 435ab59, page /, kept dep cache
export PATH=/home/user/bench/node24/bin:$PATH
mkdir -p /home/user/bench/wf/runs4
SIDES=(M P PP)
for r in 1 2 3 4 5; do for k in 0 1 2; do s=${SIDES[$(( (r + k) % 3 ))]}
  bash /home/user/bench/harness/link.sh $s >/dev/null 2>&1 || exit 1
  BENCH_PT=$([ $s = PP ] && echo 1 || echo 0) node /home/user/bench/wf/rec.mjs $s / /home/user/bench/wf/runs4/$s-$r.json
done; done
bash /home/user/bench/harness/link.sh orig
