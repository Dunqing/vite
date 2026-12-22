# Re-bundle each side's dist/node/module-runner.js for @cloudflare/vite-plugin's runner-worker.
mkdir -p /home/user/w/mr
for s in a a2 b; do d=/home/user/vite-$s; (cd $d/packages/vite && $d/node_modules/.bin/rolldown dist/node/module-runner.js --format esm --platform neutral -o /home/user/w/mr/module-runner-$s.js) || exit 1; done
