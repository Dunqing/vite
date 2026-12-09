# rounds.sh: warm-up r0 + 5 rotated rounds of nuxt `vitest run --project unit` (cold fs module cache).
# vitest-12149 version: the app's Vitest is the #12149 build (scripts/link.sh), side V added, side list rotated by one.
# C, C2: classic runner, Vite M (b0fee68 + ssr chunk cache); C2 is the A/A control on the same build.
# V: #12149's loader, vitest.lazy.config.mts (experimental.lazyImports: true), Vite M.
# P: classic runner with the runner prefetch, Vite P (b0fee68 + 435ab59's diff).
# N: Rolldown module runner, Vite M, vitest.runner.config.mts, VITEST_ROLLDOWN_MODULE_RUNNER=1.
# Every Vite build's rolldown is the same Rolldown build; the Vitest build carries every patch on every side.
W=/home/user/w; S=$W/scripts; out=${OUT:-$W/out/runs}; mkdir -p $out
# FILES=<list>: time only these test files (one path per line, relative to the app); default: the whole project
filters=""; [ -n "$FILES" ] && filters=$(cat "$FILES" | tr "\n" " ")
SIDES=${SIDES:-"C C2 V P N"}
export PATH=$W/tools/node_modules/.bin:/opt/node24/bin:$PATH
VITE_DIR=$(ls -d $W/app/node_modules/.pnpm/vite@8.4.0*/node_modules/vite)
export ROLLDOWN_MODULE_RUNNER_PATH=/home/user/rolldown/packages/rolldown/dist/experimental-module-runner.mjs
run() { # side label
  local side=$1 label=$2
  if [ $side = P ]; then bash $S/link.sh P; else bash $S/link.sh M; fi
  pf=$(grep -c prefetchImports $VITE_DIR/dist/node/module-runner.js)
  { [ $side = P ] && [ $pf != 0 ]; } || { [ $side != P ] && [ $pf = 0 ]; } || { echo VERIFY-FAIL $side $pf; exit 3; }
  rd=$(readlink -f $VITE_DIR/node_modules/rolldown)
  [ "$rd" = /home/user/rolldown/packages/rolldown ] || { echo VERIFY-FAIL rolldown $rd; exit 3; }
  [ "$(readlink -f $W/app/node_modules/vitest)" = $W/vitest/packages/vitest ] || { echo VERIFY-FAIL vitest; exit 3; }
  [ "$(readlink -f $W/vitest/packages/vitest/node_modules/vite)" = "$(readlink -f $VITE_DIR)" ] || { echo VERIFY-FAIL vitest-vite; exit 3; }
  extra=""; rr=0
  [ $side = V ] && extra="--config vitest.lazy.config.mts"
  [ $side = N ] && { extra="--config vitest.runner.config.mts"; rr=1; }
  log=$out/$label-$side.log; s=$(date +%s%N)
  (cd $W/app && VITEST_ROLLDOWN_MODULE_RUNNER=$rr BENCH_STATS=$out/$label-$side.stats.json PHASE_OUT=$out/$label-$side.phase.json \
    timeout 1200 ./node_modules/.bin/vitest run $extra --project unit --maxWorkers=4 --no-fsModuleCache $filters \
    --reporter=dot --reporter=$S/phase.mjs > $log 2>&1)
  rc=$?; ms=$(( ($(date +%s%N)-s)/1000000 ))
  clean=$(sed 's/\x1b\[[0-9;]*m//g' $log)
  files=$(echo "$clean" | grep -E '^ +Test Files ' | tail -1 | sed 's/^ *Test Files *//')
  tests=$(echo "$clean" | grep -E '^ +Tests ' | tail -1 | sed 's/^ *Tests *//')
  echo "{\"label\":\"$label\",\"side\":\"$side\",\"exit\":$rc,\"wallMs\":$ms,\"files\":\"$files\",\"tests\":\"$tests\"}" | tee -a $out/results.jsonl
}
if [ -n "$ONLY" ]; then run $ONLY ${LABEL:-trial}; exit; fi
for side in $SIDES; do run $side r0; done
read -ra SL <<< "$SIDES"
for i in 1 2 3 4 5; do
  k=$(( (i-1) % ${#SL[@]} ))
  for side in "${SL[@]:$k}" "${SL[@]:0:$k}"; do run $side r$i; done
done
echo DONE
