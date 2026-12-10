# fixture.sh <C|N> [RMR path]: the mock fixture (bench-data/vitest-rolldown-module-runner/mock-fixture, copied to
# /home/user/w/fixture with marked@15.0.12 and magic-string@0.30.17 from npm, node_modules/vite -> vite-M,
# node_modules/vitest -> the #12149 build) on the pull harness, so it runs this directory's runner code.
W=/home/user/w; RD=/home/user/rolldown/packages/rolldown
bash "$(dirname "$0")/link.sh" > /dev/null
mr=0; [ "$1" = N ] && mr=1
cd $W/fixture && VITEST_ROLLDOWN_MODULE_RUNNER=$mr ROLLDOWN_MODULE_RUNNER_PATH=${2:-$RD/dist/experimental-module-runner.mjs} \
  RUNNER_MAGIC_STRING=$W/fixture/node_modules/magic-string/package.json CI= GITHUB_ACTIONS= \
  node $W/vitest/packages/vitest/vitest.mjs run -c vitest.compat.config.mjs 2>&1 | sed 's/\x1b\[[0-9;]*m//g'
