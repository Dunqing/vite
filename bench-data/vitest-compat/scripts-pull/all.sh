# all.sh <side: C|N> <out dir>: the three suites, one after the other, with the sweep's arguments
S=$(cd "$(dirname "$0")" && pwd); side=$1 out=$2
bash $S/run.sh vitest-unit $side $out/vitest-unit
bash $S/run.sh vite-unit $side $out/vite-unit
bash $S/run.sh vue-core $side $out/vue-core --project unit --project unit-gc --project unit-jsdom
