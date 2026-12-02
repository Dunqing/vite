# ph.sh <side> <label>: one vueuse unit-project run (jsdom, --maxWorkers=4) on one side
#   A: Vite main 7ef42b1 (/home/user/vite-a) stock Vitest | A2: separate build of 7ef42b1 (/home/user/vite-a2) stock Vitest
#   B: feat/module-runner-prefetch 83f5102 (/home/user/vite) stock Vitest | C: 83f5102 + patch-vitest-static-imports.mjs
side=$1 label=$2
W=/home/user/w; out=$W/out; mkdir -p $out $W/fsmc
VT=$(cat $W/vitest-dir)
case $side in
  A) vite=/home/user/vite-a/packages/vite;; A2) vite=/home/user/vite-a2/packages/vite;;
  B|C) vite=/home/user/vite/packages/vite;; *) echo bad side; exit 2;;
esac
if [ $side = C ]; then node $W/patch-vitest-static-imports.mjs $VT >/dev/null; else node $W/patch-vitest-static-imports.mjs $VT --revert >/dev/null; fi
while read p; do ln -sfn $vite $p; done < $W/vite-link-paths
# verify the swap: resolved vite dir, its commit, prefetch code in module-runner, Vitest passthrough patch
rv=$(cd $W/vueuse && node -e "console.log(require('fs').realpathSync(require('path').dirname(require.resolve('vite/package.json',{paths:[require('fs').realpathSync('node_modules/vitest')]}))))")
pf=$(grep -c prefetchImports $rv/dist/node/module-runner.js); pv=$(cat $VT/dist/chunks/*.js | grep -c 'staticImports')
sha=$(git -C $rv rev-parse --short HEAD)
case $side in A|A2) [ $pf = 0 ] && [ $pv = 0 ];; B) [ $pf != 0 ] && [ $pv = 0 ];; C) [ $pf != 0 ] && [ $pv = 3 ];; esac || { echo "VERIFY-FAIL $side $rv pf=$pf pv=$pv"; exit 3; }
log=$out/$label-$side.log
start=$(date +%s%N)
(cd $W/vueuse && PHASE_OUT=$out/$label-$side.phase.json timeout 1800 ./node_modules/.bin/vitest run --project unit --fsModuleCachePath=$W/fsmc/$side --maxWorkers=4 --reporter=dot --reporter=$W/phase.mjs > $log 2>&1)
rc=$?; ms=$(( ($(date +%s%N)-start)/1000000 ))
tests=$(sed 's/\x1b\[[0-9;]*m//g' $log | grep -E '^ +Tests ' | tail -1 | sed 's/^ *Tests *//')
node -e "const [l,s,rc,ms,rv,sha,pf,pv,t]=process.argv.slice(1);require('fs').appendFileSync('$out/results.jsonl',JSON.stringify({label:l,side:s,exit:+rc,wallMs:+ms,vite:rv,viteSha:sha,prefetchInRunner:+pf,vitestPatchLines:+pv,tests:t,node:process.version,at:new Date().toISOString()})+'\n')" "$label" $side $rc $ms "$rv" $sha $pf $pv "$tests"
echo "$label $side exit $rc wall $ms ms vite $sha pf=$pf pv=$pv | $tests"
