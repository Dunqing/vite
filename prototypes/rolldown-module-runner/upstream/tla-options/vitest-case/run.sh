# run.sh: the two Vitest cases on classic, #12149 lazyImports, the module runner, and option B's prototype
here=$(cd "$(dirname "$0")" && pwd); W=/home/user/w; R=/home/user/rolldown/packages/rolldown/dist/experimental-module-runner.mjs
d=$W/tla-vitest-case; rm -rf $d; cp -r $here $d; mkdir -p $d/node_modules; ln -s $W/vitest/packages/vitest $d/node_modules/vitest; ln -s $W/vite-M/packages/vite $d/node_modules/vite
for side in classic lazyImports runner async; do for t in domock tla; do
  case $side in classic) e="";; lazyImports) e="LAZY=1";; runner) e="VITEST_ROLLDOWN_MODULE_RUNNER=1 ROLLDOWN_MODULE_RUNNER_PATH=$R";; async) e="VITEST_ROLLDOWN_MODULE_RUNNER=1 ROLLDOWN_MODULE_RUNNER_REAL=$R ROLLDOWN_MODULE_RUNNER_PATH=$here/../runner-async.mjs";; esac
  echo "$side $t: $(cd $d && env NO_COLOR=1 $e node node_modules/vitest/vitest.mjs run $t 2>&1 | grep -aE '^ +Tests |^(Reference|Assertion|Type)?Error' | sort -u | tr '\n' ' ' | tr -s ' ')"
done; done; rm -rf $d
