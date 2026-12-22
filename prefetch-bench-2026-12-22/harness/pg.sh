# pg.sh <side> <project> : playground SSR and HMR specs
cd /home/user/bench/vite-$1; export PATH=/opt/node24/bin:$PATH NO_COLOR=1; unset PLAYWRIGHT_SKIP_BROWSER_DOWNLOAD
timeout 560 pnpm exec vitest run -c vitest.config.e2e.ts --project $2 --reporter=default playground/ssr playground/hmr playground/environment-react-ssr playground/module-graph playground/object-hooks > ../logs/pg-$1-$2.log 2>&1; echo "$1 $2 exit $?"; grep -E "^ +(Tests|Test Files) |^ FAIL|Executable|Error:" ../logs/pg-$1-$2.log | sort | uniq -c | head -30
