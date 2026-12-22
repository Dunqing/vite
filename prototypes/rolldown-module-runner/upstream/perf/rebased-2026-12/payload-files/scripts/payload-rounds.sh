# payload-rounds.sh <nuxt|svelte> <rounds>: before (B), payload files only (F), line maps only (L), both (N),
# classic (C), lazyImports (V). Warm-up round, then a Williams design: over K rounds (K = number of variants) every
# variant runs once in every position and once after every other variant. VARIANTS=, NUXT_FILES=, EXTRA= narrow it.
. /home/user/w/scripts/common.sh
app=$1; R=$2; out=${OUT:-$W/out/payload-files}/$app; mkdir -p $out
run() { local v=$1 side=N lab=$2 log n p dir extra fl cfg; label=$lab-$v
  unset RMR_PAYLOAD_FILES RMR_LINE_MAPS
  case $v in C|V) side=$v;; B) export RMR_PAYLOAD_FILES=0 RMR_LINE_MAPS=0;; F) export RMR_LINE_MAPS=0;; L) export RMR_PAYLOAD_FILES=0;; esac
  local list; if [ $app = nuxt ]; then use $side $W/nuxt; list=.; else use $side $W/app/apps/svelte.dev; list="apps/svelte.dev packages/repl packages/site-kit"; fi
  for p in $list; do
    if [ $app = nuxt ]; then n=nuxt dir=$W/nuxt cfg=mts fl="--project unit --maxWorkers=4 $(tr '\n' ' ' < ${NUXT_FILES:-$S/nuxt-timed-files.txt}) $EXTRA"
    else n=$(basename $p) dir=$W/app/$p cfg=mjs fl=$(grep "^$p/" $S/svelte-timed-files.txt | sed "s#^$p/##" | tr '\n' ' '); fi
    extra=""; [ $side = V ] && extra="--config vitest.lazy.config.$cfg"; [ $side = N ] && extra="--config vitest.runner.config.$cfg"
    log=$out/$lab-$v-$n
    (cd $dir && VITEST_ROLLDOWN_MODULE_RUNNER=$(runner_flag $side) PHASE_OUT=$log.phase.json python3 -I $S/sample.py $log.run.json \
      ./node_modules/.bin/vitest run $extra --no-fsModuleCache $fl --reporter=dot --reporter=$S/phase.mjs > $log.log 2>&1)
    echo "$lab $v $n exit $? $(python3 -Ic "import json;j=json.load(open('$log.run.json'));print(j['wallMs'],j['mainKB']>>10,j['workerKB']>>10,j['workersKB']>>10,j['diskBytes']>>10,j['maxWorkers'])") $(sed 's/\x1b\[[0-9;]*m//g' $log.log | grep -E '^ +Tests ' | tail -1)" | tee -a $out/progress.txt
  done; }
V=(${VARIANTS:-B F L N C V}); K=${#V[@]}
case $K in 6) O="0 1 5 2 4 3";; 4) O="0 1 3 2";; 2) O="0 1";; *) exit 2;; esac
for v in "${V[@]}"; do run $v w; done
for ((r=0;r<R;r++)); do for k in $O; do run ${V[$(((k+r)%K))]} r$r; done; done
ls -d /tmp/vitest-rolldown-payloads-* 2>/dev/null; echo DONE
