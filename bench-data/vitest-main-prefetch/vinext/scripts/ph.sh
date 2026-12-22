#!/bin/bash
# ph.sh <state> <side> <label>: one integration run, appended to out/<state>/results.jsonl
#   state: cold (this side's Vite cacheDir and Vitest fsModuleCache deleted first) | warm (kept from the previous run)
#   sides: A = 7ef42b1 (/home/user/vite-a), A2 = 7ef42b1 second worktree (A/A), B = 435ab59 (/home/user/vite-b)
#   Same patched Vitest main on every side, Vitest defaults (fsModuleCache on). Runs offline (offline.sh).
state=$1 side=$2 label=$3
W=/home/user/w; S=$W/scripts; APP=$W/saas; out=$W/out/$state; mkdir -p $out
case $side in A) s=a; sha0=7ef42b1;; A2) s=a2; sha0=7ef42b1;; B) s=b; sha0=435ab59;; *) echo bad side; exit 2;; esac
vite=/home/user/vite-$s/packages/vite
for d in $APP/node_modules/.pnpm/vite@*/node_modules; do
  [ -e $d/vite.orig ] || { [ -d $d/vite ] && [ ! -L $d/vite ] && mv $d/vite $d/vite.orig; }
  ln -sfn $vite $d/vite
done
# @cloudflare/vite-plugin's bundled copy of Vite's module runner: swap in this side's
CFRW=$(dirname $(readlink -f $APP/node_modules/@cloudflare/vite-plugin/package.json))/dist/workers/runner-worker
[ -e $CFRW/module-runner.js.orig ] || cp $CFRW/module-runner.js $CFRW/module-runner.js.orig
rm -f $CFRW/module-runner.js; cp $W/mr/module-runner-$s.js $CFRW/module-runner.js
cfpf=$(grep -c -w prefetchImports $CFRW/module-runner.js)
# per-side Vite cacheDir (deps optimizer, results) and fsModuleCache, at Vitest's default paths
C=$W/cache/$side; [ $state = cold ] && rm -rf $C; mkdir -p $C/vite $C/fsmc
for p in .vite:vite .vitest-cache:fsmc; do
  l=$APP/node_modules/${p%:*}; [ -L $l ] || rm -rf $l; ln -sfn $C/${p#*:} $l
done
before=$(find $C/fsmc -type f | wc -l)
VT=$(dirname $(readlink -f $APP/node_modules/vitest/package.json))
rv=$(node -e "const fs=require('fs'),p=require('path');console.log(fs.realpathSync(p.dirname(require.resolve('vite/package.json',{paths:['$VT']}))))")
pf=$(grep -c -w prefetchImports $rv/dist/node/module-runner.js)
si=$(cat $VT/dist/chunks/*.js | grep -c staticImports)
sha=$(git -C $rv rev-parse --short=7 HEAD)
case $side in
  A|A2) [ $pf = 0 ] && [ $cfpf = 0 ];;
  B) [ $pf != 0 ] && [ $cfpf != 0 ];;
esac && [ $sha = $sha0 ] && [ $si -ge 8 ] && [ "$rv" = "$(readlink -f $vite)" ] && if [ $state = warm ]; then [ $before -gt 100 ]; else [ $before = 0 ]; fi || { echo "VERIFY-FAIL $state $side $rv sha=$sha pf=$pf cfpf=$cfpf si=$si before=$before"; exit 3; }
log=$out/$label-$side.log; ph=$out/$label-$side.phase.json; cnt=$out/$label-$side.counters.json
start=$(date +%s%N)
(cd $APP && $S/offline.sh env CLOUDFLARE_VITE_FORCE_LOCAL=true PHASE_OUT=$ph BENCH_COUNTERS=$cnt timeout 1800 ./node_modules/.bin/vitest run --config vitest.integration.config.ts --reporter=dot --reporter=$S/phase.mjs > $log 2>&1)
rc=$?; ms=$(( ($(date +%s%N)-start)/1000000 ))
tests=$(sed 's/\x1b\[[0-9;]*m//g' $log | grep -E '^ +Tests ' | tail -1 | sed 's/^ *Tests *//')
files=$(sed 's/\x1b\[[0-9;]*m//g' $log | grep -E '^ +Test Files ' | tail -1 | sed 's/^ *Test Files *//')
after=$(find $C/fsmc -type f | wc -l)
node -e "
const [l,s,rc,ms,rv,sha,pf,si,t,f,ph,cnt,before,after]=process.argv.slice(1);const fs=require('fs')
let p=null,c=null;try{p=JSON.parse(fs.readFileSync(ph,'utf8')).total}catch{};try{c=JSON.parse(fs.readFileSync(cnt,'utf8'))}catch{}
fs.appendFileSync('$out/results.jsonl',JSON.stringify({label:l,side:s,exit:+rc,wallMs:+ms,vite:rv,viteSha:sha,prefetchInRunner:+pf,staticImportsInVitest:+si,fsCacheFiles:[+before,+after],tests:t,files:f,phases:p,counters:c,node:process.version,at:new Date().toISOString()})+'\n')
console.log('$state',l,s,'exit',rc,'wall',ms,'ms vite',sha,'pf='+pf,'fsmc='+before+'>'+after,'| '+t+' | files '+f+' | '+JSON.stringify(c))
" "$label" $side $rc $ms "$rv" $sha $pf $si "$tests" "$files" $ph $cnt $before $after
