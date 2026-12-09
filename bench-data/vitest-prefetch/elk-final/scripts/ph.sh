# ph.sh <state> <side> <label>: one `vitest run` of elk on <side>, appended to out/<state>/results.jsonl
#   state: cold = Vitest 4.1 default (experimental.fsModuleCache off); warm = fsModuleCache on, own dir per side
#   A : Vite main 7ef42b1 (/home/user/vite-a)          A2: second worktree+build of 7ef42b1 (A/A control)
#   B : P1 435ab59 (/home/user/vite-b) + patch-vitest41-static-imports.mjs
# All sides: patch-vitest41-fetch-timing.mjs (bench-only per-file fetch wait, as Vitest 5.1 reports it).
state=$1 side=$2 label=$3
W=/home/user/w; S=$W/scripts; out=$W/out/$state; mkdir -p $out $W/fsmc
DIR=/home/user/elk; VT=$(realpath $DIR/node_modules/vitest); RN=$DIR/node_modules/.pnpm/@vitest+runner@4.1.11/node_modules/@vitest/runner
case $state in cold|check*) ARGS="";; warm|wcheck) ARGS="--experimental.fsModuleCache --experimental.fsModuleCachePath=$W/fsmc/$side";; *) exit 2;; esac
case $side in A) vite=/home/user/vite-a/packages/vite;; A2) vite=/home/user/vite-a2/packages/vite;; B) vite=/home/user/vite-b/packages/vite;; *) echo bad side; exit 2;; esac
node $S/patch-vitest41-static-imports.mjs $VT --revert >/dev/null && node $S/patch-vitest41-fetch-timing.mjs $VT $RN >/dev/null || exit 4
[ $side = B ] && { node $S/patch-vitest41-static-imports.mjs $VT >/dev/null || exit 4; }
while read p; do ln -sfn $vite $p; done < $W/elk-link-paths
rv=$(node -e "const fs=require('fs'),p=require('path');console.log(fs.realpathSync(p.dirname(require.resolve('vite/package.json',{paths:[fs.realpathSync('$VT')]}))))")
pf=$(grep -c prefetchImports $rv/dist/node/module-runner.js)
si=$(cat $VT/dist/chunks/*.js | grep -c 'staticImports')
ft=$(cat $VT/dist/chunks/*.js $RN/dist/*.js | grep -c 'bench-fetch-timing')
sha=$(git -C $rv rev-parse --short HEAD)
nl=$(while read p; do readlink -f $p; done < $W/elk-link-paths | sort -u | tr '\n' ' ')
case $side in
  A|A2) [ $pf = 0 ] && [ $si = 0 ] && [ $sha = 7ef42b1 ];;
  B) [ $pf != 0 ] && [ $si = 6 ] && [ $sha = 435ab59 ];;
esac && [ $ft = 2 ] && [ "$nl" = "$vite " ] && [ "$rv" = "$vite" ] || { echo "VERIFY-FAIL $state $side rv=$rv sha=$sha pf=$pf si=$si ft=$ft links=$nl"; exit 3; }
log=$out/$label-$side.log; start=$(date +%s%N)
(cd $DIR && PHASE_OUT=$out/$label-$side.phase.json timeout 900 ./node_modules/.bin/vitest run $ARGS --reporter=default --reporter=$S/phase.mjs > $log 2>&1)
rc=$?; ms=$(( ($(date +%s%N)-start)/1000000 ))
clean() { sed 's/\x1b\[[0-9;]*m//g' $log; }
tests=$(clean | grep -E '^ +Tests ' | tail -1 | sed 's/^ *Tests *//')
files=$(clean | grep -E '^ +Test Files ' | tail -1 | sed 's/^ *Test Files *//')
retried=$(clean | grep -cE 'retry|\(retry')
node -e "
const [l,s,st,rc,ms,rv,sha,pf,si,ft,t,f,rt]=process.argv.slice(1);const fs=require('fs')
fs.appendFileSync('$out/results.jsonl',JSON.stringify({label:l,side:s,state:st,exit:+rc,wallMs:+ms,vite:rv,viteSha:sha,prefetchInRunner:+pf,staticImportsPatchLines:+si,fetchTimingMarkers:+ft,tests:t,files:f,retryLines:+rt,node:process.version,at:new Date().toISOString()})+'\n')
console.log(st,l,s,'exit',rc,'wall',ms,'ms vite',sha,'pf='+pf,'si='+si,'ft='+ft,'| '+t+' | files '+f+' | retry lines '+rt)
" "$label" $side $state $rc $ms "$rv" $sha $pf $si $ft "$tests" "$files" $retried
