# link.sh <rolldown package dir>: every Vite the apps or the #12149 Vitest build resolve -> vite-M (rolldown-canary
# 833c1f0); the apps' Vitest -> the #12149 build; vite-M's rolldown -> the given build.
set -euo pipefail
W=/home/user/w; shopt -s nullglob
swap() { local d=$1 t=$2
  [ -e "$d.orig" ] || { [ -d "$d" ] && [ ! -L "$d" ]; mv "$d" "$d.orig"; }
  ln -sfn "$t" "$d"; }
for d in $W/{app,nuxt,vitest}/node_modules/.pnpm/vite@*/node_modules/vite; do swap "$d" "$W/vite-M/packages/vite"; done
for d in $W/{app,nuxt}/node_modules/.pnpm/vitest@*/node_modules/vitest; do swap "$d" "$W/vitest/packages/vitest"; done
ln -sfn "$1" "$W/vite-M/packages/vite/node_modules/rolldown"
