cd /home/user/bench; . ./env.sh; side=$1; n=$2; export PATH=/opt/node22/bin:$PATH NO_COLOR=1
python3 -I - $side <<'P'
import glob,os,sys
W='/home/user/bench'
for d in glob.glob(W+'/tanstack/node_modules/.pnpm/vite@*/node_modules'):
    p=d+'/vite'; assert os.path.islink(p); os.unlink(p); os.symlink(f'{W}/vite-{sys.argv[1]}/packages/vite',p)
P
o=out/fx/$side; rm -rf $o; mkdir -p $o; cd tanstack
seq $n | xargs -P 4 -I{} sh -c "./node_modules/.bin/vitest run --config vitest.chat.config.ts zz-prefetch-fixture > ../$o/{}.log 2>&1"
cd ..; echo "fixture $side: runs $(ls $o|wc -l) passed $(grep -lE 'Tests +1 passed' $o/*.log|wc -l) mockfail $(grep -l 'No "choice" export' $o/*.log|wc -l)"
