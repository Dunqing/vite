# rounds-bundled.sh: warm-up + 5 rounds, rotated, of
#   C classic, C2 classic (A/A), P runner prefetch (vite-P),
#   B Rolldown-bundled ssr env run by Vite's runner (vitest.bundled.config.mjs, VITEST_ROLLDOWN_RUNTIME=1),
#   N Rolldown module runner (vitest.runner.config.mjs, VITEST_ROLLDOWN_MODULE_RUNNER=1),
#   L N with lazy evaluation (ROLLDOWN_LAZY_EVALUATION=1). SIDES overrides the side list.
# Vitest carries all patches on every side; every Vite build links the same Rolldown build.
# Same Vite build (vite-M) and the same patched Vitest for every side; R sets VITEST_ROLLDOWN_RUNTIME=1 and uses vitest.bundled.config.mjs.
W=/home/user/w; S=$W/scripts; out=$W/out/${OUT:-runner}; mkdir -p $out
RMR=/home/user/rolldown/packages/rolldown/dist/experimental-module-runner.mjs
export PATH=$W/tools/node_modules/.bin:/opt/node24/bin:$PATH
run() { # side label
  local side=$1 label=$2 total=0 recs=()
  if [ $side = P ]; then bash $S/link.sh P; else bash $S/link.sh M; fi
  pf=$(grep -c prefetchImports $W/app/node_modules/.pnpm/vite@8.3.8_@types+node@22.19.20_esbuild@0.28.2_tsx@4.21.0/node_modules/vite/dist/node/module-runner.js)
  { [ $side = P ] && [ $pf != 0 ]; } || { [ $side != P ] && [ $pf = 0 ]; } || { echo VERIFY-FAIL $side $pf; exit 3; }
  for p in apps/svelte.dev packages/repl packages/site-kit; do
    n=$(basename $p); dir=$W/app/$p; log=$out/$label-$side-$n.log
    extra=""; rr=0; mr=0; le=0
    [ $side = B ] && { extra="--config vitest.bundled.config.mjs"; rr=1; }
    [ $side = N ] && { extra="--config vitest.runner.config.mjs"; mr=1; }
    [ $side = L ] && { extra="--config vitest.runner.config.mjs"; mr=1; le=1; }
    s=$(date +%s%N)
    (cd $dir && VITEST_ROLLDOWN_RUNTIME=$rr VITEST_ROLLDOWN_MODULE_RUNNER=$mr ROLLDOWN_LAZY_EVALUATION=$le ROLLDOWN_MODULE_RUNNER_PATH=$RMR PHASE_OUT=$out/$label-$side-$n.phase.json timeout 900 ./node_modules/.bin/vitest run $extra --reporter=dot --reporter=$S/phase.mjs > $log 2>&1)
    rc=$?; ms=$(( ($(date +%s%N)-s)/1000000 )); total=$((total+ms))
    tests=$(sed 's/\x1b\[[0-9;]*m//g' $log | grep -E '^ +Tests ' | tail -1 | sed 's/^ *Tests *//')
    recs+=("{\"pkg\":\"$n\",\"exit\":$rc,\"wallMs\":$ms,\"tests\":\"$tests\"}")
  done
  pk=$(IFS=,; echo "${recs[*]}")
  echo "{\"label\":\"$label\",\"side\":\"$side\",\"wallMs\":$total,\"pkgs\":[$pk]}" | tee -a $out/results.jsonl
}
read -ra SIDE_LIST <<< "${SIDES:-C C2 P N L}"
for side in "${SIDE_LIST[@]}"; do run $side r0; done
# rotate the side list by one each round
for i in 1 2 3 4 5; do
  rot=("${SIDE_LIST[@]:$((i-1))%${#SIDE_LIST[@]}}" "${SIDE_LIST[@]:0:$(((i-1)%${#SIDE_LIST[@]}))}")
  for side in "${rot[@]}"; do run $side r$i; done
done
echo DONE
exit 0
