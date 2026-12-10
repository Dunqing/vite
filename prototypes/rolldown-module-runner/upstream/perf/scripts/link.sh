# link.sh (pull harness, svelte.dev + nuxt): every Vite the apps or the #12149 Vitest build resolve -> vite-M
# (vitejs/vite rolldown-canary 833c1f0); the apps' Vitest -> the #12149 build; vite-M's rolldown -> Dunqing/rolldown
# feat/dev-module-runner 5c4ad564 (release binding). Run before every run: a setup or resume resets the rolldown link.
set -euo pipefail
W=/home/user/w; R=/home/user/rolldown/packages/rolldown; shopt -s nullglob
swap() { local d=$1 t=$2
  [ -e "$d.orig" ] || { [ -d "$d" ] && [ ! -L "$d" ]; mv "$d" "$d.orig"; }
  ln -sfn "$t" "$d"; }
for d in $W/app/node_modules/.pnpm/vite@*/node_modules/vite $W/nuxt/node_modules/.pnpm/vite@*/node_modules/vite $W/vitest/node_modules/.pnpm/vite@*/node_modules/vite; do
  swap "$d" "$W/vite-M/packages/vite"; done
for d in $W/app/node_modules/.pnpm/vitest@*/node_modules/vitest $W/nuxt/node_modules/.pnpm/vitest@*/node_modules/vitest; do
  swap "$d" "$W/vitest/packages/vitest"; done
ln -sfn "$R" "$W/vite-M/packages/vite/node_modules/rolldown"
