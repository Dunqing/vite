# rounds-svelte.sh: svelte.dev's 3 Vitest projects one after another (8 timed files), warm-up + 5 rotated rounds;
# wall = the sum of the 3 processes. ONLY=<side> LABEL=<l>: one run.
. /home/user/w/scripts/common.sh
out=${OUT:-$W/out/svelte}; mkdir -p $out
FILES=${FILES:-$S/svelte-timed-files.txt}
run() { local side=$1 total=0 recs=() p n dir log extra s rc ms filters; label=$2; use $side $W/app/apps/svelte.dev
  for p in apps/svelte.dev packages/repl packages/site-kit; do n=$(basename $p); dir=$W/app/$p; log=$out/$label-$side-$n.log
    filters=$(grep "^$p/" "$FILES" | sed "s#^$p/##" | tr "\n" " "); extra=""
    [ $side = V ] && extra="--config vitest.lazy.config.mjs"
    case $side in N*) extra="--config vitest.runner.config.mjs";; esac
    s=$(date +%s%N)
    (cd $dir && VITEST_ROLLDOWN_MODULE_RUNNER=$(runner_flag $side) PHASE_OUT=$out/$label-$side-$n.phase.json \
      timeout 900 ./node_modules/.bin/vitest run $extra --no-fsModuleCache $filters --reporter=dot --reporter=$S/phase.mjs > $log 2>&1)
    rc=$?; ms=$(( ($(date +%s%N)-s)/1000000 )); total=$((total+ms)); summarize $log
    recs+=("{\"pkg\":\"$n\",\"exit\":$rc,\"wallMs\":$ms,\"files\":\"$files\",\"tests\":\"$tests\"}"); done
  echo "{\"label\":\"$label\",\"side\":\"$side\",\"wallMs\":$total,\"pkgs\":[$(IFS=,; echo "${recs[*]}")]}" | tee -a $out/results.jsonl; }
if [ -n "$ONLY" ]; then run $ONLY ${LABEL:-trial}; exit; fi
rounds run ${SIDES:-C C2 V N Nprev}
