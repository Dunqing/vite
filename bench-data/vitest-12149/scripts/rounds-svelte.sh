# rounds-svelte.sh: svelte.dev Vitest suite (apps/svelte.dev, packages/repl, packages/site-kit, run one after
# another), warm-up r0 + 5 rounds with the side list rotated by one each round. Sides (SIDES overrides):
#   C, C2  classic runner, Vite M (b0fee68 + ssr-chunk-cache diff); C2 is the A/A control
#   V      #12149's loader: vitest.lazy.config.mjs (experimental.lazyImports: true), Vite M
#   P      classic runner + runner prefetch, Vite P (b0fee68 + 435ab59's diff)
#   N      Rolldown module runner: vitest.runner.config.mjs, VITEST_ROLLDOWN_MODULE_RUNNER=1, Vite M
# One Vitest build (vitest-dev/vitest#12149 head, with patches active only on their side) for every side;
# every Vite build's rolldown is the same Rolldown build. ONLY=<side> LABEL=<l> runs one side once.
# FILES=<list>: time only these test files (paths relative to the app, one per line).
W=/home/user/w; S=$W/scripts; out=${OUT:-$W/out/svelte}; mkdir -p $out
RD=/home/user/rolldown/packages/rolldown
export ROLLDOWN_MODULE_RUNNER_PATH=$RD/dist/experimental-module-runner.mjs
export PATH=$W/tools/node_modules/.bin:/opt/node24/bin:$PATH
PKGS="apps/svelte.dev packages/repl packages/site-kit"
verify() { # side
  local side=$1 want=$W/vite-M/packages/vite
  [ $side = P ] && want=$W/vite-P/packages/vite
  for v in $W/app/apps/svelte.dev/node_modules/vite $W/vitest/packages/vitest/node_modules/vite; do
    [ "$(readlink -f $v)" = "$want" ] || { echo VERIFY-FAIL vite $v; exit 3; }
  done
  [ "$(readlink -f $W/app/apps/svelte.dev/node_modules/vitest)" = $W/vitest/packages/vitest ] || { echo VERIFY-FAIL vitest; exit 3; }
  [ "$(readlink -f $want/node_modules/rolldown)" = $RD ] || { echo VERIFY-FAIL rolldown; exit 3; }
  pf=$(grep -c prefetchImports $want/dist/node/module-runner.js)
  { [ $side = P ] && [ $pf != 0 ]; } || { [ $side != P ] && [ $pf = 0 ]; } || { echo VERIFY-FAIL prefetch $side $pf; exit 3; }
}
run() { # side label
  local side=$1 label=$2 total=0 recs=()
  if [ $side = P ]; then bash $S/link.sh P; else bash $S/link.sh M; fi
  verify $side
  for p in $PKGS; do
    n=$(basename $p); dir=$W/app/$p; log=$out/$label-$side-$n.log
    filters=""
    if [ -n "$FILES" ]; then
      filters=$(grep "^$p/" "$FILES" | sed "s#^$p/##" | tr "\n" " ")
      [ -n "$filters" ] || continue
    fi
    extra=""; mr=0
    [ $side = V ] && extra="--config vitest.lazy.config.mjs"
    [ $side = N ] && { extra="--config vitest.runner.config.mjs"; mr=1; }
    s=$(date +%s%N)
    (cd $dir && VITEST_ROLLDOWN_MODULE_RUNNER=$mr PHASE_OUT=$out/$label-$side-$n.phase.json \
      timeout 900 ./node_modules/.bin/vitest run $extra --no-fsModuleCache $filters --reporter=dot --reporter=$S/phase.mjs > $log 2>&1)
    rc=$?; ms=$(( ($(date +%s%N)-s)/1000000 )); total=$((total+ms))
    clean=$(sed 's/\x1b\[[0-9;]*m//g' $log)
    files=$(echo "$clean" | grep -E '^ +Test Files ' | tail -1 | sed 's/^ *Test Files *//')
    tests=$(echo "$clean" | grep -E '^ +Tests ' | tail -1 | sed 's/^ *Tests *//')
    recs+=("{\"pkg\":\"$n\",\"exit\":$rc,\"wallMs\":$ms,\"files\":\"$files\",\"tests\":\"$tests\"}")
  done
  pk=$(IFS=,; echo "${recs[*]}")
  echo "{\"label\":\"$label\",\"side\":\"$side\",\"wallMs\":$total,\"pkgs\":[$pk]}" | tee -a $out/results.jsonl
}
if [ -n "$ONLY" ]; then run $ONLY ${LABEL:-trial}; exit; fi
read -ra SIDE_LIST <<< "${SIDES:-C C2 V P N}"
for side in "${SIDE_LIST[@]}"; do run $side r0; done
for i in 1 2 3 4 5; do
  k=$(( (i-1) % ${#SIDE_LIST[@]} ))
  for side in "${SIDE_LIST[@]:$k}" "${SIDE_LIST[@]:0:$k}"; do run $side r$i; done
done
echo DONE
