#!/bin/bash
# usage: link.sh <A|A2|B|orig> -- swap both pnpm-resolved Vite packages.
set -euo pipefail
ROOT=$(cd "$(dirname "$0")/.." && pwd -P)
APP="$ROOT/app/apps/svelte.dev"
case $1 in A|A2|B|orig) ;; *) exit 1;; esac
shopt -s nullglob
packages=("$ROOT"/app/node_modules/.pnpm/vite@*/node_modules)
[ "${#packages[@]}" -eq 2 ] || { printf 'Expected two Vite package resolutions\n' >&2; exit 1; }
for dir in "${packages[@]}"; do
  d="$dir/vite"
  if [ "$1" = orig ]; then
    if [ -d "$d.orig" ]; then
      [ ! -e "$d" ] || [ -L "$d" ] || exit 1
      [ ! -L "$d" ] || unlink "$d"
      mv "$d.orig" "$d"
    fi
  else
    target="$ROOT/vite-$1/packages/vite"
    if [ ! -e "$d.orig" ]; then
      [ -d "$d" ] && [ ! -L "$d" ] || exit 1
      mv "$d" "$d.orig"
    fi
    [ ! -e "$d" ] || [ -L "$d" ] || exit 1
    [ ! -L "$d" ] || unlink "$d"
    ln -s "$target" "$d"
    [ "$(cd "$d" && pwd -P)" = "$target" ] || exit 1
  fi
done
if [ "$1" != orig ]; then
  loaded=$(node -p 'require.resolve("vite", { paths: [process.argv[1]] })' "$APP")
  [ "$loaded" = "$target/dist/node/index.js" ] || { printf 'Unexpected Vite: %s\n' "$loaded" >&2; exit 1; }
  if [ "$1" = B ]; then
    grep -q 'fetchedModule\.staticImports' "$target/dist/node/module-runner.js"
  elif grep -q 'fetchedModule\.staticImports' "$target/dist/node/module-runner.js"; then
    printf 'Unexpected prefetch in %s\n' "$loaded" >&2
    exit 1
  fi
  printf 'Verified %s: %s\n' "$1" "$loaded" >&2
fi
