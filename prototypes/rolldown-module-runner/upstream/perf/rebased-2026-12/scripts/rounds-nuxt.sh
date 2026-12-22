# rounds-nuxt.sh: nuxt `unit` (306 timed files, 4 workers), warm-up + 5 rotated rounds, with the main vitest
# process's peak RSS (the dev server lives there) sampled every 200 ms. ONLY=<side> LABEL=<l>: one run.
. /home/user/w/scripts/common.sh
out=${OUT:-$W/out/nuxt}; mkdir -p $out
filters=$(tr "\n" " " < $S/nuxt-timed-files.txt)
run() { local side=$1; label=$2; use $side $W/nuxt
  local extra="" log=$out/$label-$side.log s pid p r peak=0 rc ms
  [ $side = V ] && extra="--config vitest.lazy.config.mts"
  case $side in N*) extra="--config vitest.runner.config.mts";; esac
  cd $W/nuxt; s=$(date +%s%N)
  VITEST_ROLLDOWN_MODULE_RUNNER=$(runner_flag $side) PHASE_OUT=$out/$label-$side.phase.json \
    timeout 1200 ./node_modules/.bin/vitest run $extra --project unit --maxWorkers=4 --no-fsModuleCache $filters \
    --reporter=dot --reporter=$S/phase.mjs > $log 2>&1 &
  pid=$!
  while kill -0 $pid 2>/dev/null; do
    for p in $(pgrep -f "vitest[^ ]* run --"); do
      case "$(readlink /proc/$p/exe 2>/dev/null)" in */node*) ;; *) continue;; esac
      r=$(awk '/VmRSS/{print $2}' /proc/$p/status 2>/dev/null); [ -n "$r" ] && [ "$r" -gt "$peak" ] && peak=$r
    done; sleep 0.2; done
  wait $pid; rc=$?; ms=$(( ($(date +%s%N)-s)/1000000 )); summarize $log
  echo "{\"label\":\"$label\",\"side\":\"$side\",\"exit\":$rc,\"wallMs\":$ms,\"peakRssKB\":$peak,\"files\":\"$files\",\"tests\":\"$tests\"}" | tee -a $out/results.jsonl; }
if [ -n "$ONLY" ]; then run $ONLY ${LABEL:-trial}; exit; fi
rounds run ${SIDES:-C C2 V N Nprev}
