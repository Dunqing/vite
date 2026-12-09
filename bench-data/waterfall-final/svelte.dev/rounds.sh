#!/bin/bash
# rounds.sh <first> <last>: sides M, M2, U, P rotated each round; page /, kept dep cache (one cacheDir per side)
export PATH=/opt/node24/bin:$PATH
H=/home/user/vite/bench-data/waterfall-final/svelte.dev; O=/home/user/w/wfout; mkdir -p $O
SIDES=(M M2 U P)
for ((r=$1; r<=$2; r++)); do for k in 0 1 2 3; do s=${SIDES[$(( (r + k) % 4 ))]}
  bash $H/link.sh $s || exit 1
  node $H/rec.mjs $s / $O/$s-$r.json
done; done
bash $H/link.sh orig
echo ROUNDS-DONE
