#!/bin/bash
# link.sh <M|M2|U|P|orig>: swap every pnpm-resolved Vite package of the app for a build.
# M=vite-A (7ef42b1), M2=vite-A2 (7ef42b1), U=vite-U (7dff772, no limit), P=vite-B (435ab59)
set -euo pipefail
W=/home/user/w; shopt -s nullglob
case $1 in M) b=A;; M2) b=A2;; U) b=U;; P) b=B;; orig) b=;; *) exit 1;; esac
for d in $W/app/node_modules/.pnpm/vite@*/node_modules/vite; do
  if [ "$1" = orig ]; then
    if [ -d "$d.orig" ]; then [ ! -L "$d" ] || unlink "$d"; mv "$d.orig" "$d"; fi
  else
    [ -e "$d.orig" ] || mv "$d" "$d.orig"
    ln -sfn $W/vite-$b/packages/vite "$d"
  fi
done
if [ "$1" != orig ]; then
  r=$W/vite-$b/packages/vite/dist/node/module-runner.js
  pf=$(grep -c prefetchImports $r || true); sha=$(git -C $W/vite-$b rev-parse --short HEAD)
  echo "linked $1 -> vite-$b $sha prefetchImports=$pf"
fi
