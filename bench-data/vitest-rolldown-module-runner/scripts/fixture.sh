# fixture.sh <C|N>: run the mock fixture (zz-mocks, inside apps/svelte.dev for its packages) on one side
W=/home/user/w; F=$W/app/apps/svelte.dev/zz-mocks
RMR=/home/user/rolldown/packages/rolldown/dist/experimental-module-runner.mjs
export PATH=$W/tools/node_modules/.bin:$PATH
cfg=vite.config.js; mr=0; [ "$1" = N ] && { cfg=vitest.runner.config.mjs; mr=1; }
cd $F && VITEST_ROLLDOWN_MODULE_RUNNER=$mr ROLLDOWN_MODULE_RUNNER_PATH=$RMR ../node_modules/.bin/vitest run --config $cfg --reporter=verbose 2>&1 | sed 's/\x1b\[[0-9;]*m//g'
