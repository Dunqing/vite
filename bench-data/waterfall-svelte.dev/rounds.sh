#!/bin/bash
# 3 rounds, M and P alternating, page /, kept dep cache
export PATH=/home/user/bench/node24/bin:$PATH
mkdir -p /home/user/bench/wf/runs
for r in 1 2 3; do for s in M P; do [ $r = 2 ] && s=$([ $s = M ] && echo P || echo M)
  bash /home/user/bench/harness/link.sh $s >/dev/null 2>&1 || exit 1
  node /home/user/bench/wf/rec.mjs $s / /home/user/bench/wf/runs/$s-$r.json
done; done
bash /home/user/bench/harness/link.sh orig
