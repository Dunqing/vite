# ph.sh <suite> <state> <side> <label>: one Vitest run, appended to out/<suite>-<state>/results.jsonl
#   suite: unit | integration; state: cold (Vitest 4 default, no fs module cache) | warm (fs module cache on, own dir per side)
#   sides: A = 7ef42b1 (/home/user/vite-a), A2 = 7ef42b1 second worktree (A/A), B = 435ab59 (/home/user/vite-p2)
#   B gets patch-vitest4-static-imports.mjs in the warm state only (cold needs no passthrough).
#   Every side gets patch-vitest4-fetchwait.mjs (timing only). Runs offline (offline.sh).
suite=$1 state=$2 side=$3 label=$4
W=/home/user/w; S=$W/scripts; APP=$W/saas; out=$W/out/$suite-$state; mkdir -p $out $W/fsmc/$suite $W/vcache/$suite-$state
. $W/paths.env   # VT, VR
case $side in A) vite=/home/user/vite-a/packages/vite; sha0=7ef42b1;; A2) vite=/home/user/vite-a2/packages/vite; sha0=7ef42b1;; B) vite=/home/user/vite-p2/packages/vite; sha0=435ab59;; *) echo bad side; exit 2;; esac
node $S/patch-vitest4-static-imports.mjs $VT --revert >/dev/null || exit 4
[ $side = B ] && [ $state = warm ] && { node $S/patch-vitest4-static-imports.mjs $VT >/dev/null || exit 4; }
node $S/patch-vitest4-fetchwait.mjs $VT $VR >/dev/null || exit 4
for d in $APP/node_modules/.pnpm/vite@*/node_modules; do
  [ -e $d/vite.orig ] || { [ -d $d/vite ] && [ ! -L $d/vite ] && mv $d/vite $d/vite.orig; }
  ln -sfn $vite $d/vite
done
# @cloudflare/vite-plugin ships its own bundled copy of Vite's module runner into workerd: swap in this side's (rolldown --format esm --platform neutral)
[ -e $CFRW/module-runner.js.orig ] || cp $CFRW/module-runner.js $CFRW/module-runner.js.orig
case $side in A) mr=a;; A2) mr=a2;; B) mr=b;; esac
rm -f $CFRW/module-runner.js; cp $W/mr/module-runner-$mr.js $CFRW/module-runner.js
cfpf=$(grep -c -w prefetchImports $CFRW/module-runner.js)
# per-side Vite cache dir (deps optimizer, Vitest results cache)
[ -L $APP/node_modules/.vite ] || rm -rf $APP/node_modules/.vite
ln -sfn $W/vcache/$suite-$state/$side $APP/node_modules/.vite; mkdir -p $W/vcache/$suite-$state/$side
rv=$(node -e "const fs=require('fs'),p=require('path');console.log(fs.realpathSync(p.dirname(require.resolve('vite/package.json',{paths:['$VT']}))))")
pf=$(grep -c -w prefetchImports $rv/dist/node/module-runner.js)
si=$(grep -c 'staticImports' $VT/dist/chunks/cli-api.*.js)
fw=$(grep -c '__bfWrap' $VT/dist/chunks/startVitestModuleRunner*.js)
sha=$(git -C $rv rev-parse --short HEAD)
case $side in
  A|A2) [ $pf = 0 ] && [ $cfpf = 0 ] && [ $si = 0 ];;
  B) [ $pf != 0 ] && [ $cfpf != 0 ] && if [ $state = warm ]; then [ $si = 6 ]; else [ $si = 0 ]; fi;;
esac && [ $sha = $sha0 ] && [ $fw = 2 ] && [ "$rv" = "$(readlink -f $vite)" ] || { echo "VERIFY-FAIL $suite $state $side $rv sha=$sha pf=$pf cfpf=$cfpf si=$si fw=$fw"; exit 3; }
case $suite in
  unit) args="--config vitest.unit.config.ts"; envx="";;
  integration) args="--config vitest.integration.config.ts"; envx="CLOUDFLARE_VITE_FORCE_LOCAL=true";;
esac
[ $state = warm ] && args="$args --experimental.fsModuleCache --experimental.fsModuleCachePath=$W/fsmc/$suite/$side"
log=$out/$label-$side.log; ph=$out/$label-$side.phase.json
start=$(date +%s%N)
(cd $APP && $W/offline.sh env $envx PHASE_OUT=$ph timeout 1800 ./node_modules/.bin/vitest run $args --reporter=dot --reporter=$S/phase.mjs > $log 2>&1)
rc=$?; ms=$(( ($(date +%s%N)-start)/1000000 ))
tests=$(sed 's/\x1b\[[0-9;]*m//g' $log | grep -E '^ +Tests ' | tail -1 | sed 's/^ *Tests *//')
files=$(sed 's/\x1b\[[0-9;]*m//g' $log | grep -E '^ +Test Files ' | tail -1 | sed 's/^ *Test Files *//')
node -e "
const [l,s,rc,ms,rv,sha,pf,si,t,f,ph]=process.argv.slice(1);const fs=require('fs')
let p=null;try{p=JSON.parse(fs.readFileSync(ph,'utf8')).total}catch{}
fs.appendFileSync('$out/results.jsonl',JSON.stringify({label:l,side:s,exit:+rc,wallMs:+ms,vite:rv,viteSha:sha,prefetchInRunner:+pf,staticImportsPatchLines:+si,tests:t,files:f,phases:p,node:process.version,at:new Date().toISOString()})+'\n')
console.log('$suite-$state',l,s,'exit',rc,'wall',ms,'ms vite',sha,'pf='+pf,'si='+si,'| '+t+' | files '+f+' | '+JSON.stringify(p))
" "$label" $side $rc $ms "$rv" $sha $pf $si "$tests" "$files" $ph
