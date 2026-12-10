# rounds-nuxt.sh (pull harness): nuxt `vitest run --project unit --maxWorkers=4 --no-fsModuleCache`; warm-up r0 + 5
# rounds, side list rotated by one each round. Sides and builds as rounds-svelte.sh (V: vitest.lazy.config.mts,
# N: vitest.runner.config.mts). FILES=<list>: only those test files. ONLY=<side> LABEL=<l>: one run.
. /home/user/w/scripts/common.sh
out=${OUT:-$W/out/nuxt}; mkdir -p $out
filters=""; [ -n "$FILES" ] && filters=$(cat "$FILES" | tr "\n" " ")
run() { local side=$1 label=$2
  verify $W/nuxt
  extra=""; mr=0
  [ $side = V ] && extra="--config vitest.lazy.config.mts"
  [ $side = N ] && { extra="--config vitest.runner.config.mts"; mr=1; }
  log=$out/$label-$side.log; s=$(date +%s%N)
  (cd $W/nuxt && VITEST_ROLLDOWN_MODULE_RUNNER=$mr PHASE_OUT=$out/$label-$side.phase.json \
    timeout 1200 ./node_modules/.bin/vitest run $extra --project unit --maxWorkers=4 --no-fsModuleCache $filters \
    --reporter=dot --reporter=$S/phase.mjs > $log 2>&1)
  rc=$?; ms=$(( ($(date +%s%N)-s)/1000000 )); summarize $log
  echo "{\"label\":\"$label\",\"side\":\"$side\",\"exit\":$rc,\"wallMs\":$ms,\"files\":\"$files\",\"tests\":\"$tests\"}" | tee -a $out/results.jsonl; }
if [ -n "$ONLY" ]; then run $ONLY ${LABEL:-trial}; exit; fi
rounds run ${SIDES:-C C2 V N}
