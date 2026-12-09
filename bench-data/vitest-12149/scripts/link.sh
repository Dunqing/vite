# link.sh <M|P|orig>: point every Vite package that the app or the #12149 Vitest build resolves at
# a side's build (vite-M: b0fee68 + ssr-chunk-cache diff; vite-P: b0fee68 + 435ab59's diff),
# the app's Vitest at the #12149 build, and every Vite build's rolldown at the shared Rolldown build.
set -euo pipefail
W=/home/user/w; R=/home/user/rolldown/packages/rolldown; shopt -s nullglob
swap() { # dir target
  local d=$1 t=$2
  [ -e "$d.orig" ] || { [ -d "$d" ] && [ ! -L "$d" ]; mv "$d" "$d.orig"; }
  ln -sfn "$t" "$d"
}
restore() { local d=$1; if [ -d "$d.orig" ]; then [ ! -L "$d" ] || unlink "$d"; mv "$d.orig" "$d"; fi; }
for d in $W/app/node_modules/.pnpm/vite@*/node_modules/vite $W/vitest/node_modules/.pnpm/vite@*/node_modules/vite; do
  if [ "$1" = orig ]; then restore "$d"; else swap "$d" "$W/vite-$1/packages/vite"; fi
done
for d in $W/app/node_modules/.pnpm/vitest@*/node_modules/vitest; do
  if [ "$1" = orig ]; then restore "$d"; else swap "$d" "$W/vitest/packages/vitest"; fi
done
# a setup or resume resets these to npm rolldown: relink every time
for s in M P; do ln -sfn "$R" "$W/vite-$s/packages/vite/node_modules/rolldown"; done
