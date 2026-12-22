# run.sh <side A|A2|B> <label>: one cold run of the 3 Vitest projects, then one warm run (cache kept),
# appended to out/{cold,warm}/results.jsonl
side=$1 label=$2
W=/home/user/w; S=$W/scripts
export PATH=/opt/node24/bin:$PATH
bash $S/link.sh $side || exit 4
build=$W/vite-$side/packages/vite; want=$( [ $side = B ] && echo 435ab59 || echo 7ef42b1 )
for p in apps/svelte.dev packages/repl packages/site-kit; do bash $S/clear.sh $side $(basename $p); done
for state in cold warm; do
  out=${OUT:-$W/out}/$state; mkdir -p $out; total=0; recs=()
  for p in apps/svelte.dev packages/repl packages/site-kit; do
    n=$(basename $p); dir=$W/app/$p
    vt=$(readlink -f $dir/node_modules/vitest)
    rv=$(node -e "const fs=require('fs'),p=require('path');console.log(fs.realpathSync(p.dirname(require.resolve('vite/package.json',{paths:[process.argv[1]]}))))" $vt)
    rr=$(node -e "const fs=require('fs'),p=require('path');console.log(fs.realpathSync(p.dirname(require.resolve('vite/module-runner',{paths:[process.argv[1]]}))))" $vt)
    pf=$(grep -c prefetchImports $rv/dist/node/module-runner.js)
    si=$(cat $vt/dist/chunks/*.js | grep -c __vitestStaticImports)
    sha=$(git -C $rv rev-parse --short=7 HEAD)
    ok=1; [ "$rv" = "$build" ] && [ "$rr" = "$build/dist/node" ] && [ $sha = $want ] && [ $si = 4 ] || ok=0
    if [ $side = B ]; then [ $pf != 0 ] || ok=0; else [ $pf = 0 ] || ok=0; fi
    [ $ok = 1 ] || { echo "VERIFY-FAIL $state $side $n rv=$rv rr=$rr sha=$sha pf=$pf si=$si"; exit 3; }
    log=$out/$label-$side-$n.log
    s=$(date +%s%N)
    (cd $dir && PHASE_OUT=$out/$label-$side-$n.phase.json timeout 900 ./node_modules/.bin/vitest run --fsModuleCachePath=$W/fsmc/$side/$n --reporter=dot --reporter=$S/phase.mjs > $log 2>&1)
    rc=$?; ms=$(( ($(date +%s%N)-s)/1000000 )); total=$((total+ms))
    clean() { sed 's/\x1b\[[0-9;]*m//g' $log | grep -E "^ +$1 " | tail -1 | sed "s/^ *$1 *//"; }
    recs+=("$(node -e 'const a=process.argv.slice(1);console.log(JSON.stringify({pkg:a[0],exit:+a[1],wallMs:+a[2],tests:a[3],files:a[4],duration:a[5],vite:a[6],viteSha:a[7],prefetchInRunner:+a[8],staticImportsPatchMarkers:+a[9]}))' $n $rc $ms "$(clean Tests)" "$(clean 'Test Files')" "$(clean Duration)" $rv $sha $pf $si)")
  done
  pk=$(IFS=,; echo "${recs[*]}")
  node -e "const r={label:'$label',state:'$state',side:'$side',wallMs:$total,pkgs:[$pk],node:process.version,at:new Date().toISOString()};require('fs').appendFileSync('$out/results.jsonl',JSON.stringify(r)+'\n');console.log(r.label,r.state,r.side,'wall',r.wallMs,r.pkgs.map(p=>p.pkg+':'+p.exit+':'+p.wallMs+'ms '+p.tests).join(' | '))"
done
