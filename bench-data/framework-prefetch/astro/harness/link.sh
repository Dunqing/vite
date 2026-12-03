#!/bin/bash
# link.sh <M|M2|MP|P|PP|orig>: point every pnpm-resolved Vite package of the docs app at a build.
set -euo pipefail
APP=/home/user/withastro/docs
case $1 in M|M2|P|orig) build=$1;; MP) build=M;; PP) build=P;; *) exit 1;; esac
shopt -s nullglob
packages=("$APP"/node_modules/.pnpm/vite@*/node_modules)
[ "${#packages[@]}" -ge 1 ] || { echo 'No Vite package resolutions' >&2; exit 1; }
for dir in "${packages[@]}"; do
  d="$dir/vite"
  if [ "$1" = orig ]; then
    if [ -d "$d.orig" ]; then [ ! -L "$d" ] || unlink "$d"; mv "$d.orig" "$d"; fi
  else
    target=/home/user/fp/node_modules/vite-$build/packages/vite
    if [ ! -e "$d.orig" ]; then [ -d "$d" ] && [ ! -L "$d" ] || exit 1; mv "$d" "$d.orig"; fi
    [ ! -L "$d" ] || unlink "$d"
    ln -s "$target" "$d"
  fi
done
if [ "$1" != orig ]; then
  loaded=$(cd $APP && /opt/node24/bin/node -p 'require("fs").realpathSync(require.resolve("vite",{paths:[require("fs").realpathSync("node_modules/astro")]}))')
  [ "$loaded" = "$target/dist/node/index.js" ] || { echo "Unexpected Vite: $loaded" >&2; exit 1; }
  p=0; grep -q -w prefetchImports "$(dirname "$loaded")/module-runner.js" && p=1
  case "$1:$p" in M:0|M2:0|MP:0|P:1|PP:1) ;; *) echo "Unexpected prefetchImports=$p" >&2; exit 1;; esac
  echo "Verified $1: prefetchImports=$p $loaded" >&2
fi
