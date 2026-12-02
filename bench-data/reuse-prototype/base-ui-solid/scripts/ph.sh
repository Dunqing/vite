# ph.sh <suite> <side> <label> [extra vitest args]  (from ../base-ui-solid/scripts/ph.sh; sides switch the Vite build)
#   main: vitejs/vite 342ad04, ndA | aa: second build of 342ad04, ndB | branch: 69a00a8, ndA | proto: a28829e, ndA
s=$1 side=$2 label=$3; shift 3
W=/home/user/w; out=${OUT:-$W/out}; mkdir -p $out
dir=$W/base-ui-solid; ncfg=vitest.package.config.mts; envs=(VITEST_ENV=chromium TZ=UTC); mapfile -t fargs < $W/files/base-ui-solid/files.txt
inst=ndA
case $side in
  main) vite=/home/user/sides/main;;
  aa) vite=/home/user/sides/main2; inst=ndB;;
  branch) vite=/home/user/sides/branch;;
  proto) vite=/home/user/sides/proto;;
esac
ln -sfn $vite $(cat $W/vite-link-path-$s)
envs+=(ND_FS_CACHE=$W/fsmc/$s-$side ND_BROWSER_PACKAGE=$W/$inst/w-$s/node_modules/@native-dom/vitest/dist/browser/index.js ND_ENVIRONMENT=$W/$inst/w-$s/node_modules/@native-dom/vitest/dist/index.js)
start=$(date +%s%N)
(cd $dir && env "${envs[@]}" PHASE_OUT=$out/$label-$s-$side.phase.json timeout 1800 node /home/user/native-dom/research/browser-mode/scripts/perf/t75/mem-run2.mjs $out/mem.jsonl "$label $s $side" -- npx vitest run --config $ncfg --fsModuleCachePath=$W/fsmc/$s-$side --maxWorkers=4 "${fargs[@]}" --reporter=default --reporter=$W/phase.mjs "$@" > $out/$label-$s-$side.log 2>&1)
rc=$?; echo "$label $s $side exit $rc wall $(( ($(date +%s%N)-start)/1000000 )) ms $(grep -o '\[phases\].*' $out/$label-$s-$side.log) $(grep -E '^ +Tests ' $out/$label-$s-$side.log | tail -1)"
