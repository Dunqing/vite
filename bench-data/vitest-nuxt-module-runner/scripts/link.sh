# link.sh <M|P|orig>: point the app's pnpm-resolved Vite package at a side's build
set -euo pipefail
W=/home/user/w; shopt -s nullglob
for d in $W/app/node_modules/.pnpm/vite@*/node_modules/vite; do
  if [ "$1" = orig ]; then
    if [ -d "$d.orig" ]; then [ ! -L "$d" ] || unlink "$d"; mv "$d.orig" "$d"; fi
  else
    t=$W/vite-$1/packages/vite
    [ -e "$d.orig" ] || { [ -d "$d" ] && [ ! -L "$d" ]; mv "$d" "$d.orig"; }
    ln -sfn "$t" "$d"
  fi
done
