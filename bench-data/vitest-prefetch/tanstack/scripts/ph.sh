# ph.sh <state> <side> <label>: one `vitest run --config vitest.chat.config.ts` of tanstack.com
#   state: nocache (project default, fs module cache off) | warm (--experimental.fsModuleCache, per-side dir)
#   A: Vite 7ef42b1 (/home/user/vite-a); A2: second build of 7ef42b1 (/home/user/vite-a2), A/A control
#   Every side has patch-vitest4-fetch-timing.mjs (measurement only, from the react-router run).
#   B: Vite P1 7dff772 (/home/user/vite-p) + patch-vitest4-static-imports.mjs
state=$1 side=$2 label=$3
W=/home/user/w; S=$W/scripts; out=$W/out/$state; mkdir -p $out $W/fsmc
DIR=/home/user/tanstack/tanstack.com
VT=$(realpath $DIR/node_modules/vitest); VR=$(realpath $VT/../@vitest/runner)
case $state in nocache) CACHE=;; warm) CACHE="--experimental.fsModuleCache --experimental.fsModuleCachePath=$W/fsmc/$side";; *) exit 2;; esac
node $S/patch-vitest4-static-imports.mjs $VT --revert >/dev/null || exit 4
case $side in B) node $S/patch-vitest4-static-imports.mjs $VT >/dev/null || exit 4;; esac
bash $S/link.sh $side || exit 4
# verify: the Vite that Vitest resolves, its commit, prefetch in its runner, Vitest patch lines
rv=$(node -e "const fs=require('fs'),p=require('path');console.log(fs.realpathSync(p.dirname(require.resolve('vite/package.json',{paths:['$VT']}))))")
rvm=$(node -e "const fs=require('fs');console.log(fs.realpathSync(require.resolve('vite/module-runner',{paths:['$VT']})))")
pf=$(grep -c prefetchImports $rvm)
si=$(cat $VT/dist/chunks/*.js | grep -c 'staticImports')
sha=$(git -C $rv rev-parse --short HEAD)
ft=$(cat $VT/dist/chunks/startVitestModuleRunner.*.js $VR/dist/*.js | grep -c __benchFW)
case $side in
  A) [ $pf = 0 ] && [ $si = 0 ] && [ $sha = 7ef42b1 ] && [ $rv = /home/user/vite-a/packages/vite ];;
  A2) [ $pf = 0 ] && [ $si = 0 ] && [ $sha = 7ef42b1 ] && [ $rv = /home/user/vite-a2/packages/vite ];;
  B) [ $pf != 0 ] && [ $si = 6 ] && [ $sha = 7dff772 ] && [ $rv = /home/user/vite-p/packages/vite ];;
esac && [ $ft = 2 ] || { echo "VERIFY-FAIL $state $side $rv sha=$sha pf=$pf si=$si ft=$ft"; exit 3; }
log=$out/$label-$side.log
start=$(date +%s%N)
(cd $DIR && PHASE_OUT=$out/$label-$side.phase.json timeout 1800 ./node_modules/.bin/vitest run --config vitest.chat.config.ts $CACHE --reporter=dot --reporter=$S/phase.mjs > $log 2>&1)
rc=$?; ms=$(( ($(date +%s%N)-start)/1000000 ))
tests=$(sed 's/\x1b\[[0-9;]*m//g' $log | grep -E '^ +Tests ' | tail -1 | sed 's/^ *Tests *//')
files=$(sed 's/\x1b\[[0-9;]*m//g' $log | grep -E '^ +Test Files ' | tail -1 | sed 's/^ *Test Files *//')
failed=$(sed 's/\x1b\[[0-9;]*m//g' $log | grep -E '^ FAIL ' | sort -u | tr '\n' ';')
node -e "
const [l,s,rc,ms,rv,sha,pf,si,t,f,failed]=process.argv.slice(1);const fs=require('fs')
fs.appendFileSync('$out/results.jsonl',JSON.stringify({label:l,side:s,exit:+rc,wallMs:+ms,vite:rv,viteSha:sha,prefetchInRunner:+pf,staticImportsPatchLines:+si,tests:t,files:f,failed,node:process.version,at:new Date().toISOString()})+'\n')
console.log(l,s,'exit',rc,'wall',ms,'ms vite',sha,'pf='+pf,'si='+si,'| '+t+' | files '+f)
" "$label" $side $rc $ms "$rv" $sha $pf $si "$tests" "$files" "$failed"
