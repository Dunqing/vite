# ph.sh <state> <side> <label>: one `vitest run` of elk on <side>, appended to out/<state>/results.jsonl
#   state: cold = side's fs module cache and Vite cacheDir removed first; warm = kept (run right after that side's cold run)
#   A: Vite 7ef42b1 (vite-a)  A2: second worktree+build of 7ef42b1  B: 435ab59 (vite-b)
# Vitest defaults on every side; only the Vite behind elk's two store dirs changes.
state=$1 side=$2 label=$3
W=/home/user/w; S=$W/scripts; out=$W/out/$state; C=$W/cache/$side; mkdir -p $out
DIR=/home/user/elk; VT=$(realpath $DIR/node_modules/vitest)
case $side in A) vite=/home/user/vite-a/packages/vite;; A2) vite=/home/user/vite-a2/packages/vite;; B) vite=/home/user/vite-b/packages/vite;; *) echo bad side; exit 2;; esac
[ $state = cold ] && rm -rf $C
mkdir -p $C/fs $C/vite
for p in "$DIR/node_modules/.vitest-cache:$C/fs" "$DIR/node_modules/.vite:$C/vite"; do
  l=${p%:*}; [ -e $l ] && [ ! -L $l ] && { echo "VERIFY-FAIL $l is a real dir"; exit 3; }; ln -sfn ${p#*:} $l; done
while read p; do ln -sfn $vite $p; done < $S/elk-link-paths
rv=$(node -e "const fs=require('fs'),p=require('path');console.log(fs.realpathSync(p.dirname(require.resolve('vite/package.json',{paths:[fs.realpathSync('$VT')]}))))")
pf=$(grep -c prefetchImports $rv/dist/node/module-runner.js)
si=$(cat $VT/dist/chunks/*.js | grep -c 'staticImports')
sha=$(git -C $rv rev-parse --short=7 HEAD)
nl=$(while read p; do readlink -f $p; done < $S/elk-link-paths | sort -u | tr '\n' ' ')
case $side in A|A2) [ $pf = 0 ] && [ $sha = 7ef42b1 ];; B) [ $pf != 0 ] && [ $sha = 435ab59 ];; esac \
  && [ $si = 8 ] && [ "$nl" = "$vite " ] && [ "$rv" = "$vite" ] || { echo "VERIFY-FAIL $state $side rv=$rv sha=$sha pf=$pf si=$si links=$nl"; exit 3; }
before=$(find $C/fs -type f | wc -l)
log=$out/$label-$side.log; start=$(date +%s%N)
(cd $DIR && PHASE_OUT=$out/$label-$side.phase.json timeout 900 ./node_modules/.bin/vitest run --reporter=default --reporter=$S/phase.mjs > $log 2>&1)
rc=$?; ms=$(( ($(date +%s%N)-start)/1000000 ))
clean() { sed 's/\x1b\[[0-9;]*m//g' $log; }
tests=$(clean | grep -E '^ +Tests ' | tail -1 | sed 's/^ *Tests *//')
files=$(clean | grep -E '^ +Test Files ' | tail -1 | sed 's/^ *Test Files *//')
cache=$(clean | grep -E '^ +Cache ' | tail -1 | sed 's/^ *Cache *//')
retried=$(clean | grep -cE 'retry|\(retry')
node -e "
const [l,s,st,rc,ms,rv,sha,pf,si,t,f,rt,c,b]=process.argv.slice(1);const fs=require('fs')
fs.appendFileSync('$out/results.jsonl',JSON.stringify({label:l,side:s,state:st,exit:+rc,wallMs:+ms,vite:rv,viteSha:sha,prefetchInRunner:+pf,staticImportsLines:+si,tests:t,files:f,retryLines:+rt,cache:c,cacheFilesBefore:+b,node:process.version,at:new Date().toISOString()})+'\n')
console.log(st,l,s,'exit',rc,'wall',ms,'vite',sha,'| '+t+' | files '+f+' | retry '+rt+' | cache files before '+b+' | '+c)
" "$label" $side $state $rc $ms "$rv" $sha $pf $si "$tests" "$files" $retried "$cache" $before
