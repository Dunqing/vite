# link.sh: point every Vite that the Vitest #12149 workspace and vuejs/core resolve at
# vite-M (b0fee68 + ssr-chunk-cache diff), and vite-M's rolldown at the Rolldown build.
# A setup or resume resets these: run before every N run.
set -euo pipefail
W=/home/user/w; R=/home/user/rolldown/packages/rolldown; shopt -s nullglob
swap() { local d=$1 t=$2
  [ -e "$d.orig" ] || { [ -d "$d" ] && [ ! -L "$d" ]; mv "$d" "$d.orig"; }
  ln -sfn "$t" "$d"; }
for d in $W/vitest/node_modules/.pnpm/vite@*/node_modules/vite $W/core/node_modules/.pnpm/vite@*/node_modules/vite; do
  swap "$d" "$W/vite-M/packages/vite"; done
ln -sfn "$R" "$W/vite-M/packages/vite/node_modules/rolldown"
# the vuejs/core and Vite suites run on the #12149 Vitest build
for d in $W/core/node_modules/.pnpm/vitest@*/node_modules/vitest $W/vite-M/node_modules/.pnpm/vitest@*/node_modules/vitest; do
  swap "$d" "$W/vitest/packages/vitest"; done
for d in $W/vitest/node_modules/.pnpm/vite@*/node_modules/vite $W/core/node_modules/.pnpm/vite@*/node_modules/vite $W/core/node_modules/.pnpm/vitest@*/node_modules/vitest $W/vite-M/node_modules/.pnpm/vitest@*/node_modules/vitest; do
  echo "$d -> $(realpath $d)"; done
echo "rolldown -> $(realpath $W/vite-M/packages/vite/node_modules/rolldown)"
