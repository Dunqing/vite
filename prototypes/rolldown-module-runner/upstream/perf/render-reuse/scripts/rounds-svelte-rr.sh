# rounds-svelte.sh (pull harness): svelte.dev's 3 Vitest projects one after another; warm-up r0 + 5 rounds, side list
# rotated by one each round. Sides: C, C2 classic runner (C2 = A/A); V #12149 lazyImports (vitest.lazy.config.mjs);
# N Rolldown module runner (vitest.runner.config.mjs, VITEST_ROLLDOWN_MODULE_RUNNER=1). Every side: Vite M
# (rolldown-canary 833c1f0) on Rolldown 5c4ad564 release, Vitest #12149 4e8041b + scripts-pull patch.
# ONLY=<side> LABEL=<l> runs one side once; FILES=<list> times only those files (paths relative to the app root).
. /home/user/w/scripts/common.sh
# rr: every side on the e5bb04d4 release binding except NR (ea1598b8); default (empty) runner entry; the binding is copied into dist per run.
verify() { bash $S/link.sh; local b=N2; [ "$side" = NR ] && b=NR2
  cp $W/bins/$b.node $RD/dist/rolldown-binding.linux-x64-gnu.node; echo "$label $side $b $(md5sum < $W/bins/$b.node | cut -c1-8)" >> $out/bins.txt; }
out=${OUT:-$W/out/rr-svelte}; mkdir -p $out
PKGS="apps/svelte.dev packages/repl packages/site-kit"
run() { local side=$1 label=$2 total=0 recs=()
  verify $W/app/apps/svelte.dev
  for p in $PKGS; do n=$(basename $p); dir=$W/app/$p; log=$out/$label-$side-$n.log; filters=""
    if [ -n "$FILES" ]; then filters=$(grep "^$p/" "$FILES" | sed "s#^$p/##" | tr "\n" " "); [ -n "$filters" ] || continue; fi
    extra=""; mr=0
    [ $side = V ] && extra="--config vitest.lazy.config.mjs"
    case $side in N*)  extra="--config vitest.runner.config.mjs"; mr=1;; esac
    s=$(date +%s%N)
    (cd $dir && VITEST_ROLLDOWN_MODULE_RUNNER=$mr PHASE_OUT=$out/$label-$side-$n.phase.json \
      timeout 900 ./node_modules/.bin/vitest run $extra --no-fsModuleCache $filters --reporter=dot --reporter=$S/phase.mjs > $log 2>&1)
    rc=$?; ms=$(( ($(date +%s%N)-s)/1000000 )); total=$((total+ms)); summarize $log
    recs+=("{\"pkg\":\"$n\",\"exit\":$rc,\"wallMs\":$ms,\"files\":\"$files\",\"tests\":\"$tests\"}"); done
  pk=$(IFS=,; echo "${recs[*]}")
  echo "{\"label\":\"$label\",\"side\":\"$side\",\"wallMs\":$total,\"pkgs\":[$pk]}" | tee -a $out/results.jsonl; }
if [ -n "$ONLY" ]; then run $ONLY ${LABEL:-trial}; exit; fi
rounds run ${SIDES:-C C2 V N}
