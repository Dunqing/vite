export PATH=/home/user/w/pnpm12/node_modules/.bin:/opt/node24/bin:$PATH
for s in A A2 B; do cd /home/user/w/vite-$s && pnpm install --frozen-lockfile > /home/user/w/vite-$s-install.log 2>&1 && cd packages/vite && ../../node_modules/.bin/rolldown --config rolldown.config.ts > /home/user/w/vite-$s-build.log 2>&1; echo "$s rc=$? prefetch=$(grep -c prefetchImports dist/node/module-runner.js)"; done
