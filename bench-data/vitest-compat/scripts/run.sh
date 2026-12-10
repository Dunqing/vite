# run.sh <suite: vitest-unit|vite-unit|vue-core> <side: C|N> <out dir> [extra vitest args...]
# Same builds on both sides (Vitest #12149 4e8041b + N dist patches, vite-M, Rolldown 5bf932d release);
# N sets VITEST_ROLLDOWN_MODULE_RUNNER=1, which the patched dist and the suite's vitest.compat.config.ts read.
set -uo pipefail
S=$(cd "$(dirname "$0")" && pwd); suite=$1 side=$2 out=$3; shift 3
W=/home/user/w; RD=/home/user/rolldown/packages/rolldown
bash $S/link.sh > /dev/null
[ "$(realpath $W/vite-M/packages/vite/node_modules/rolldown)" = "$RD" ] || { echo "rolldown link wrong"; exit 1; }
ls $RD/dist/*.node > /dev/null || { echo "no binding in rolldown dist"; exit 1; }
case $suite in
  vitest-unit) dir=$W/vitest/test/unit; ms=$W/vitest/node_modules/.pnpm/magic-string@0.30.21 ;;
  vite-unit) dir=$W/vite-M; ms=$W/vite-M/node_modules/.pnpm/magic-string@0.30.21 ;;
  vue-core) dir=$W/core; ms=$W/core/node_modules/.pnpm/magic-string@0.30.21 ;;
esac
mr=0; [ "$side" = N ] && mr=1
mkdir -p $out; out=$(cd $out && pwd)
cd $dir
VITEST_ROLLDOWN_MODULE_RUNNER=$mr ROLLDOWN_MODULE_RUNNER_PATH=$RD/dist/experimental-module-runner.mjs \
  RUNNER_MAGIC_STRING=$ms/node_modules/magic-string/package.json CI= GITHUB_ACTIONS= \
  timeout ${COMPAT_TIMEOUT:-2400} node $W/vitest/packages/vitest/vitest.mjs run -c vitest.compat.config.ts \
  --reporter=default --reporter=json --outputFile.json=$out/$side.json "$@" > $out/$side.log 2>&1
echo "exit $?" >> $out/$side.log
tail -n 8 $out/$side.log
