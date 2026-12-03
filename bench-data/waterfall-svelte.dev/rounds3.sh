#!/bin/bash
# 3 rounds of M, MP, P (rotated), page /, kept dep cache
export PATH=/home/user/bench/node24/bin:$PATH
mkdir -p /home/user/bench/wf/runs3
SIDES=(M MP P)
for r in 1 2 3; do for k in 0 1 2; do s=${SIDES[$(( (r + k) % 3 ))]}
  build=$([ $s = P ] && echo P || echo M)
  bash /home/user/bench/harness/link.sh $build >/dev/null 2>&1 || exit 1
  BENCH_PT=$([ $s = MP ] && echo 1 || echo 0) node /home/user/bench/wf/rec.mjs $s / /home/user/bench/wf/runs3/$s-$r.json
done; done
bash /home/user/bench/harness/link.sh orig
