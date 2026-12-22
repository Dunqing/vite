# stress.sh <side> <n> <parallel> [warm] : repeat the failing tanstack file, count failures
cd /home/user/bench; . ./env.sh; side=$1; n=$2; p=$3; mode=${4:-cold}
export PATH=/opt/node22/bin:$PATH NO_COLOR=1
python3 -I - $side <<'P'
import glob,os,sys
W='/home/user/bench'
for d in glob.glob(W+'/tanstack/node_modules/.pnpm/vite@*/node_modules'):
    p=d+'/vite'; assert os.path.islink(p); os.unlink(p); os.symlink(f'{W}/vite-{sys.argv[1]}/packages/vite',p)
P
o=out/stress/$mode-$side; rm -rf $o; mkdir -p $o; cd tanstack
x=""; [ $mode = warm ] && x="--experimental.fsModuleCache --experimental.fsModuleCachePath=/home/user/bench/fsmc/tanstack/$side/tanstack"
seq $n | xargs -P $p -I{} unshare -n sh -c "python3 -I ../h/loup.py; exec ./node_modules/.bin/vitest run --config vitest.chat.config.ts harness-tests/core/jev-task-decisions.test.ts $x > ../$o/{}.log 2>&1"
cd ..; echo "$mode $side: runs $(ls $o | wc -l) passed $(grep -lE '^ +Tests +11 passed|^ +Tests +[0-9]+ passed \(' $o/*.log | wc -l) mockfail $(grep -l 'No "choice" export' $o/*.log | wc -l)"
