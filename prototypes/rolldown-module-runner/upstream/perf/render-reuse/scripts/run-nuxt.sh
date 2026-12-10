# run-nuxt.sh SIDE LABEL [extra env via env]: one nuxt unit run on the timed files, like rounds-nuxt.sh,
# plus peak RSS of the main vitest process (the dev server lives there) sampled every 200 ms.
. /home/user/w/scripts/common.sh
out=${OUT:-$W/out/rr}; mkdir -p $out
side=$1; label=$2
filters=$(cat ${FILESLIST:-$S/nuxt-timed-files.txt} | tr "\n" " ")
bash $S/link.sh
extra=""; mr=0
[ -n "$BIN" ] && cp $BIN $RD/dist/rolldown-binding.linux-x64-gnu.node && echo "binding $(md5sum < $BIN | cut -c1-8)" >> $out/$label-$side.bin
[ $side = V ] && extra="--config vitest.lazy.config.mts"
case $side in N*) extra="--config vitest.runner.config.mts"; mr=1;; esac
log=$out/$label-$side.log; s=$(date +%s%N)
cd $W/nuxt
VITEST_ROLLDOWN_MODULE_RUNNER=$mr PHASE_OUT=$out/$label-$side.phase.json \
  timeout 1200 ./node_modules/.bin/vitest run $extra --project unit --maxWorkers=4 --no-fsModuleCache $filters \
  --reporter=dot --reporter=$S/phase.mjs > $log 2>&1 &
pid=$!; peak=0
while kill -0 $pid 2>/dev/null; do
  for p in $(pgrep -f "vitest[^ ]* run --" ); do
    case "$(readlink /proc/$p/exe 2>/dev/null)" in */node*) ;; *) continue;; esac
    r=$(awk '/VmRSS/{print $2}' /proc/$p/status 2>/dev/null); [ -n "$r" ] && [ "$r" -gt "$peak" ] && peak=$r
  done; sleep 0.2; done
wait $pid; rc=$?; ms=$(( ($(date +%s%N)-s)/1000000 )); summarize $log
echo "{\"label\":\"$label\",\"side\":\"$side\",\"exit\":$rc,\"wallMs\":$ms,\"peakRssKB\":$peak,\"files\":\"$files\",\"tests\":\"$tests\"}" | tee -a $out/results.jsonl
