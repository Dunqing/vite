# ph.sh <state> <side> <label>: one Vitest run of react-router-website, appended to out/<state>/results.jsonl
#   state: cold = project default (experimental.fsModuleCache off; every run transforms the graph)
#          warm = --experimental.fsModuleCache with a per-side cache dir filled by earlier runs
#   side:  A = main 7ef42b1 (/home/user/vite-a), A2 = second build of 7ef42b1 (/home/user/vite-a2),
#          B = 435ab59 (/home/user/vite-b) + patch-vitest4-static-imports.mjs
#   Every side has patch-vitest4-fetch-timing.mjs (measurement only).
state=$1 side=$2 label=$3
W=/home/user/w-rr; S=$W/scripts; out=$W/out/$state; mkdir -p $out $W/fsmc
APP=/home/user/remix-run/react-router-website
. $W/paths.env   # VT, VR
export PATH=/opt/node24/bin:$PATH
case $side in A) b=a; want=7ef42b1;; A2) b=a2; want=7ef42b1;; B) b=b; want=435ab59;; C) b=c; want=7dff772;; D) b=d; want=435ab59;; *) echo bad side; exit 2;; esac
node $S/patch-vitest4-static-imports.mjs $VT --revert >/dev/null || exit 4
[ $side = B -o $side = C -o $side = D ] && { node $S/patch-vitest4-static-imports.mjs $VT >/dev/null || exit 4; }
bash $S/link.sh $b || exit 4
rv=$(node -e "const fs=require('fs'),p=require('path');console.log(fs.realpathSync(p.dirname(require.resolve('vite/package.json',{paths:[fs.realpathSync('$VT')]}))))")
pf=$(grep -c prefetchImports $rv/dist/node/module-runner.js)
si=$(grep -c staticImports $VT/dist/chunks/cli-api.*.js)
ft=$(cat $VT/dist/chunks/startVitestModuleRunner.*.js $VR/dist/chunk-artifact.js | grep -c __benchFW)
sha=$(git -C $rv rev-parse --short HEAD)
[ $rv = /home/user/vite-$b/packages/vite ] && [ $sha = $want ] && [ $ft = 2 ] && case $side in
  A|A2) [ $pf = 0 ] && [ $si = 0 ];;
  B|C|D) [ $pf != 0 ] && [ $si = 6 ];;
esac || { echo "VERIFY-FAIL $state $side $rv sha=$sha pf=$pf si=$si ft=$ft"; exit 3; }
case $state in
  cold) cache="";;
  warm) cache="--experimental.fsModuleCache --experimental.fsModuleCachePath=$W/fsmc/$side";;
esac
log=$out/$label-$side.log; ph=$out/$label-$side.phase.json; rm -f $ph
start=$(date +%s%N)
(cd $APP && PHASE_OUT=$ph timeout 600 ./node_modules/.bin/vitest run $cache --reporter=dot --reporter=$S/phase.mjs > $log 2>&1)
rc=$?; ms=$(( ($(date +%s%N)-start)/1000000 ))
tests=$(sed 's/\x1b\[[0-9;]*m//g' $log | grep -E '^ +Tests ' | tail -1 | sed 's/^ *Tests *//')
files=$(sed 's/\x1b\[[0-9;]*m//g' $log | grep -E '^ +Test Files ' | tail -1 | sed 's/^ *Test Files *//')
node -e "
const [l,s,st,rc,ms,rv,sha,pf,si,t,f,ph]=process.argv.slice(1);const fs=require('fs')
let p=null;try{p=JSON.parse(fs.readFileSync(ph,'utf8')).total}catch{}
fs.appendFileSync('$out/results.jsonl',JSON.stringify({label:l,side:s,state:st,exit:+rc,wallMs:+ms,vite:rv,viteSha:sha,prefetchInRunner:+pf,staticImportsPatchLines:+si,tests:t,files:f,phases:p,node:process.version,at:new Date().toISOString()})+'\n')
console.log(st,l,s,'exit',rc,'wall',ms,'ms vite',sha,'pf='+pf,'si='+si,'| '+t+' | files '+f+' | '+JSON.stringify(p))
" "$label" $side $state $rc $ms "$rv" $sha $pf $si "$tests" "$files" $ph
