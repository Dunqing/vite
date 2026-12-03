# run.sh <state nocache|warm> <side A|A2|B> <label>: one run of the 3 Vitest projects, appended to out/<state>/results.jsonl
state=$1 side=$2 label=$3
W=/home/user/w; S=$W/scripts; out=$W/out/$state; mkdir -p $out
export PATH=/opt/node24/bin:$PATH
RUNNER=$W/app/node_modules/.pnpm/@vitest+runner@4.1.8/node_modules/@vitest/runner
while read V; do node $S/patch-vitest4-static-imports.mjs $V --revert >/dev/null || exit 4
  [ $side = B ] && { node $S/patch-vitest4-static-imports.mjs $V >/dev/null || exit 4; }; done < $W/vitest-dirs.txt
bash $S/link.sh $side || exit 4
build=$W/vite-$side/packages/vite; want=$( [ $side = B ] && echo 7dff772 || echo 7ef42b1 )
cmd=""; total=0; recs=()
for p in apps/svelte.dev packages/repl packages/site-kit; do
  n=$(basename $p); dir=$W/app/$p
  vt=$(readlink -f $dir/node_modules/vitest)
  rv=$(node -e "const fs=require('fs'),p=require('path');console.log(fs.realpathSync(p.dirname(require.resolve('vite/package.json',{paths:[process.argv[1]]}))))" $vt)
  rr=$(node -e "const fs=require('fs'),p=require('path');console.log(fs.realpathSync(p.dirname(require.resolve('vite/module-runner',{paths:[process.argv[1]]}))))" $vt)
  pf=$(grep -c prefetchImports $rv/dist/node/module-runner.js); si=$(cat $vt/dist/chunks/*.js | grep -c 'si4\*/')
  ft=$( (cat $vt/dist/chunks/*.js $RUNNER/dist/*.js) | grep -c 'bench-ft')
  sha=$(git -C $rv rev-parse --short HEAD)
  ok=1; [ "$rv" = "$build" ] && [ "$rr" = "$build/dist/node" ] && [ $sha = $want ] && [ $ft = 2 ] || ok=0
  if [ $side = B ]; then [ $pf != 0 ] && [ $si = 6 ] || ok=0; else [ $pf = 0 ] && [ $si = 0 ] || ok=0; fi
  [ $ok = 1 ] || { echo "VERIFY-FAIL $state $side $n rv=$rv rr=$rr sha=$sha pf=$pf si=$si ft=$ft"; exit 3; }
  extra=""; [ $state = warm ] && extra="--experimental.fsModuleCache --experimental.fsModuleCachePath=$W/fsmc/$side/$n"
  log=$out/$label-$side-$n.log
  s=$(date +%s%N)
  (cd $dir && PHASE_OUT=$out/$label-$side-$n.phase.json timeout 900 ./node_modules/.bin/vitest run $extra --reporter=dot --reporter=$S/phase.mjs > $log 2>&1)
  rc=$?; ms=$(( ($(date +%s%N)-s)/1000000 )); total=$((total+ms))
  tests=$(sed 's/\x1b\[[0-9;]*m//g' $log | grep -E '^ +Tests ' | tail -1 | sed 's/^ *Tests *//')
  files=$(sed 's/\x1b\[[0-9;]*m//g' $log | grep -E '^ +Test Files ' | tail -1 | sed 's/^ *Test Files *//')
  dur=$(sed 's/\x1b\[[0-9;]*m//g' $log | grep -E '^ +Duration ' | tail -1 | sed 's/^ *Duration *//')
  recs+=("$(node -e 'const a=process.argv.slice(1);console.log(JSON.stringify({pkg:a[0],exit:+a[1],wallMs:+a[2],tests:a[3],files:a[4],duration:a[5],vite:a[6],viteSha:a[7],prefetchInRunner:+a[8],staticImportsPatchMarkers:+a[9]}))' $n $rc $ms "$tests" "$files" "$dur" $rv $sha $pf $si)")
done
pk=$(IFS=,; echo "${recs[*]}")
node -e "const r={label:'$label',state:'$state',side:'$side',wallMs:$total,pkgs:[$pk],node:process.version,at:new Date().toISOString()};require('fs').appendFileSync('$out/results.jsonl',JSON.stringify(r)+'\n');console.log(r.label,r.state,r.side,'wall',r.wallMs,r.pkgs.map(p=>p.pkg+':'+p.exit+':'+p.wallMs+'ms '+p.tests).join(' | '))"
