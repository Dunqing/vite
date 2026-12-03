#!/bin/bash
# link.sh <a|a2|b|orig>: point every pnpm-resolved Vite package of the project at /home/user/vite-<side>/packages/vite.
set -euo pipefail
APP=/home/user/remix-run/react-router-website
shopt -s nullglob
dirs=("$APP"/node_modules/.pnpm/vite@*/node_modules)
[ "${#dirs[@]}" -ge 1 ] || { echo 'no vite resolutions' >&2; exit 1; }
for dir in "${dirs[@]}"; do
  d="$dir/vite"
  if [ "$1" = orig ]; then
    if [ -d "$d.orig" ]; then [ ! -L "$d" ] || unlink "$d"; mv "$d.orig" "$d"; fi
  else
    target=/home/user/vite-$1/packages/vite
    [ -d $target ] || exit 1
    if [ ! -e "$d.orig" ]; then [ -d "$d" ] && [ ! -L "$d" ] || exit 1; mv "$d" "$d.orig"; fi
    [ ! -L "$d" ] || unlink "$d"
    ln -s "$target" "$d"
  fi
done
