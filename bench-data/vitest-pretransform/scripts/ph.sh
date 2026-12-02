# ph.sh <suite> <side> <label>: one Vitest run of <suite> on <side>, appended to out/<suite>/results.jsonl
#   A : Vite main 7ef42b1 (/home/user/vite-a), stock Vitest (pre-transform forced off)
#   A2: second clone+build of 7ef42b1 (/home/user/vite-a2), stock Vitest (A/A control)
#   P : A's build, Vitest patched to not force pre-transform off, BENCH_PT=1 sets it true in the suite config
#   B : feat/module-runner-prefetch e06f75a (/home/user/vite) + patch-vitest-static-imports.mjs
#   BP: B plus P's change
suite=$1 side=$2 label=$3
W=/home/user/w; S=$W/scripts; out=$W/out/$suite; mkdir -p $out $W/fsmc/$suite
. $W/suites/$suite.env   # DIR, ARGS, VT (vitest package dir), LINKS (file with vite dirs to swap)
case $side in
  A|P) vite=/home/user/vite-a/packages/vite;; A2) vite=/home/user/vite-a2/packages/vite;;
  B|BP) vite=/home/user/vite/packages/vite;; *) echo bad side; exit 2;;
esac
# reset both patches, then apply what this side needs (pt before si: si backs up the file as it is)
node $S/patch-vitest-static-imports.mjs $VT --revert >/dev/null && node $S/patch-vitest-pretransform.mjs $VT --revert >/dev/null || exit 4
case $side in P|BP) node $S/patch-vitest-pretransform.mjs $VT >/dev/null || exit 4; export BENCH_PT=1;; *) unset BENCH_PT;; esac
case $side in B|BP) node $S/patch-vitest-static-imports.mjs $VT >/dev/null || exit 4;; esac
while read p; do ln -sfn $vite $p; done < $LINKS
# verify the swap
rv=$(cd $DIR && node -e "const fs=require('fs'),p=require('path');console.log(fs.realpathSync(p.dirname(require.resolve('vite/package.json',{paths:[fs.realpathSync('$VT')]}))))")
pf=$(grep -c prefetchImports $rv/dist/node/module-runner.js)
si=$(cat $VT/dist/chunks/*.js | grep -c 'staticImports')
pt=$(cat $VT/dist/chunks/*.js | grep -c 'bench-pt')
sha=$(git -C $rv rev-parse --short HEAD)
case $side in
  A|A2) [ $pf = 0 ] && [ $si = 0 ] && [ $pt = 0 ] && [ $sha = 7ef42b1 ];;
  P) [ $pf = 0 ] && [ $si = 0 ] && [ $pt = 2 ] && [ $sha = 7ef42b1 ];;
  B) [ $pf != 0 ] && [ $si = 3 ] && [ $pt = 0 ] && [ $sha = e06f75a ];;
  BP) [ $pf != 0 ] && [ $si = 3 ] && [ $pt = 2 ] && [ $sha = e06f75a ];;
esac || { echo "VERIFY-FAIL $suite $side $rv sha=$sha pf=$pf si=$si pt=$pt"; exit 3; }
log=$out/$label-$side.log; stats=$out/$label-$side.stats.json; rm -f $stats
start=$(date +%s%N)
(cd $DIR && BENCH_STATS=$stats PHASE_OUT=$out/$label-$side.phase.json timeout 1800 ./node_modules/.bin/vitest run $ARGS --fsModuleCachePath=$W/fsmc/$suite/$side --maxWorkers=4 --reporter=dot --reporter=$S/phase.mjs > $log 2>&1)
rc=$?; ms=$(( ($(date +%s%N)-start)/1000000 ))
tests=$(sed 's/\x1b\[[0-9;]*m//g' $log | grep -E '^ +Tests ' | tail -1 | sed 's/^ *Tests *//')
files=$(sed 's/\x1b\[[0-9;]*m//g' $log | grep -E '^ +Test Files ' | tail -1 | sed 's/^ *Test Files *//')
pte=$(grep -c 'Pre-transform error' $log)
node -e "
const [l,s,rc,ms,rv,sha,pf,si,pt,t,f,pte,stats]=process.argv.slice(1);const fs=require('fs')
let st=null;try{st=JSON.parse(fs.readFileSync(stats,'utf8'))}catch{}
fs.appendFileSync('$out/results.jsonl',JSON.stringify({label:l,side:s,exit:+rc,wallMs:+ms,vite:rv,viteSha:sha,prefetchInRunner:+pf,staticImportsPatchLines:+si,pretransformPatchMarkers:+pt,tests:t,files:f,pretransformErrors:+pte,stats:st,node:process.version,at:new Date().toISOString()})+'\n')
const pre=st?st.servers.map(x=>JSON.stringify(x.envs)+' srv='+x.server).join(' | '):'no-stats'
console.log(l,s,'exit',rc,'wall',ms,'ms vite',sha,'pf='+pf,'si='+si,'pt='+pt,'| '+t+' | files '+f+' | ptErr '+pte+' | transforms '+JSON.stringify(st&&st.transforms)+' | pre '+pre)
" "$label" $side $rc $ms "$rv" $sha $pf $si $pt "$tests" "$files" $pte $stats
