# ph.sh <suite> <side> <label> [extra vitest args]  (t196's ph.sh, sides switch the Vite build)
#   base: Vite main 342ad04 | aa: same build, ndB install | pf: feat/module-runner-prefetch 69a00a8 | t196: main + VITEST_PREFETCH=1
s=$1 side=$2 label=$3; shift 3
W=/home/user/w; out=${OUT:-$W/out}; mkdir -p $out
case $s in
  base-ui-solid) dir=$W/base-ui-solid; ncfg=vitest.package.config.mts; envs=(VITEST_ENV=chromium TZ=UTC); fargs=(); mapfile -t fargs < $W/files/base-ui-solid/files.txt;;
  vueuse) dir=$W/vueuse; ncfg=vitest.native-dom.config.ts; envs=(NATIVE_DOM_REALWORLD_DOM=native-dom); fargs=();;
esac
inst=ndA; vite=/home/user/vite-base/packages/vite
case $side in
  aa) inst=ndB;;
  pf) vite=/home/user/vite/packages/vite;;
  t196) envs+=(VITEST_PREFETCH=1);;
esac
ln -sfn $vite $(cat $W/vite-link-path-$s)
envs+=(ND_FS_CACHE=$W/fsmc/$s-$side ND_BROWSER_PACKAGE=$W/$inst/w-$s/node_modules/@native-dom/vitest/dist/browser/index.js NATIVE_DOM_REALWORLD_ENVIRONMENT=$W/$inst/w-$s/node_modules/@native-dom/vitest/dist/index.js)
start=$(date +%s%N)
(cd $dir && env "${envs[@]}" PHASE_OUT=$out/$label-$s-$side.phase.json timeout 1800 node /home/user/native-dom/research/browser-mode/scripts/perf/t75/mem-run2.mjs $out/mem.jsonl "$label $s $side" -- npx vitest run --config $ncfg --fsModuleCachePath=$W/fsmc/$s-$side --maxWorkers=4 "${fargs[@]}" --reporter=dot --reporter=$W/phase.mjs "$@" > $out/$label-$s-$side.log 2>&1)
rc=$?; echo "$label $s $side exit $rc wall $(( ($(date +%s%N)-start)/1000000 )) ms $(grep -o '\[phases\].*' $out/$label-$s-$side.log) $(grep -E '^ +Tests ' $out/$label-$s-$side.log | tail -1)"
