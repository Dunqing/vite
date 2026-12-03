#!/bin/bash
# rounds.sh <outdir> <first> <last> <port> <page>...: sides (BENCH_SIDES, default "M M2 MP P PP") rotated per round.
set -u
B=/home/user/bench; OUT=$1; A=$2; Z=$3; PORT=$4; shift 4; PAGES=("$@")
SIDES=(${BENCH_SIDES:-M M2 MP P PP}); N=${#SIDES[@]}
export PATH=/opt/node24/bin:$PATH BENCH_REBUNDLE=1
mkdir -p $OUT
for ((r=A; r<=Z; r++)); do for ((k=0; k<N; k++)); do s=${SIDES[$(( (r + k) % N ))]}
  for p in "${PAGES[@]}"; do
    v=$($B/gen/link.sh $s) || { echo "{\"round\":$r,\"side\":\"$s\",\"page\":\"$p\",\"error\":\"link\"}" >> $OUT/results.jsonl; continue; }
    line=$(BENCH_CACHE_DIR=node_modules/.vite-bench-$s node $B/gen/run-one.mjs $B/app vite.config.ts $s $p $OUT $r $PORT) || line="{\"round\":$r,\"side\":\"$s\",\"page\":\"$p\",\"error\":true}"
    after=$(md5sum < $(ls $B/app/node_modules/.pnpm/@cloudflare+vite-plugin@*/node_modules/@cloudflare/vite-plugin/dist/workers/runner-worker/module-runner.js) | cut -c1-12)
    node -e 'const [l,v,a]=process.argv.slice(1);const o=JSON.parse(l),w=JSON.parse(v);console.log(JSON.stringify({...o,swap:{...w,cf_runner_md5_after:a}}))' "$line" "$v" "$after" >> $OUT/results.jsonl
  done
done; done
$B/gen/link.sh orig
