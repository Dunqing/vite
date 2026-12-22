export NEW_SHA=61f68d34; . /home/user/w/scripts/common.sh; P=/home/user/vite/bench-data/vitest-compat; O=$W/out/compat-payloads; rm -rf $O; mkdir -p $O
rm -rf $W/fixture; cp -r /home/user/vite/bench-data/vitest-rolldown-module-runner/mock-fixture $W/fixture; mkdir -p $W/fixture/node_modules; cd $W/fixture
for p in marked@15.0.12 magic-string@0.30.17 @jridgewell/sourcemap-codec@1.5.0; do t=$(npm pack -s $p); n=${p%@*}; mkdir -p node_modules/$n; tar xzf $t -C node_modules/$n --strip-components=1; rm $t; done
ln -s $W/vite-M/packages/vite node_modules/vite; ln -s $W/vitest/packages/vitest node_modules/vitest
sed -e "s#/home/user/w/scripts/runner-config.mjs#$P/scripts-pull/runner-config.mjs#" -e "s#export default runner(base, import.meta.dirname)#export default process.env.VITEST_ROLLDOWN_MODULE_RUNNER === '1' ? runner(base, import.meta.dirname) : base#" vitest.runner.config.mjs > vitest.compat.config.mjs
for s in C N; do bash $P/scripts-pull/fixture.sh $s > $O/fixture-$s.log; done
export RMR_TOP_LEVEL_THIS=0
for s in C N; do bash $P/scripts-pull/all.sh $s $O > $O/all-$s.txt 2>&1; done
unset RMR_TOP_LEVEL_THIS
cd $W/nuxt
for s in C N; do use $s $W/nuxt; e=""; [ $s = N ] && e="--config vitest.runner.config.mts"; VITEST_ROLLDOWN_MODULE_RUNNER=$(runner_flag $s) timeout 1500 ./node_modules/.bin/vitest run $e --project unit --maxWorkers=4 --no-fsModuleCache --reporter=dot --reporter=json --outputFile.json=$O/nuxt-$s.json > $O/nuxt-$s.log 2>&1; done
for s in C N; do ONLY=$s LABEL=gate OUT=$O/svelte bash $W/scripts/rounds-svelte.sh > $O/svelte-$s.txt 2>&1; done
ls -d /tmp/vitest-rolldown-payloads-* > $O/left.txt 2>&1
echo DONE
