#!/bin/bash
# usage: link.sh <M|M2|MP|P|PP|orig> -- swap every pnpm-resolved Vite package of the app for a build.
# MP uses the M build and PP the P build; pre-transform is set by BENCH_PT in rounds.sh.
set -euo pipefail
ROOT=${BENCH_ROOT:-/home/user/bench}
APP="$ROOT/app"
case $1 in M|M2|P|orig) build=$1;; MP) build=M;; PP) build=P;; *) exit 1;; esac
shopt -s nullglob
packages=("$APP"/node_modules/.pnpm/vite@*/node_modules)
[ "${#packages[@]}" -ge 1 ] || { printf 'No Vite package resolutions\n' >&2; exit 1; }
for dir in "${packages[@]}"; do
  d="$dir/vite"
  if [ "$1" = orig ]; then
    if [ -d "$d.orig" ]; then
      [ ! -e "$d" ] || [ -L "$d" ] || exit 1
      [ ! -L "$d" ] || unlink "$d"
      mv "$d.orig" "$d"
    fi
  else
    target="$ROOT/vite-$build/packages/vite"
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
  rrdev=$(node -p 'require("fs").realpathSync(require.resolve("vite", { paths: [require("path").dirname(require.resolve("@react-router/dev/package.json", { paths: [process.argv[1]] }))] }))' "$APP")
  [ "$rrdev" = "$target/dist/node/index.js" ] || { printf 'Unexpected Vite for @react-router/dev: %s\n' "$rrdev" >&2; exit 1; }
  runner="$(dirname "$loaded")/module-runner.js"
  prefetch=0
  if grep -q -w 'prefetchImports' "$runner"; then prefetch=1; fi
  case "$1:$prefetch" in
    M:0|M2:0|MP:0|P:1|PP:1) ;;
    *) printf 'Unexpected prefetchImports=%s in %s\n' "$prefetch" "$runner" >&2; exit 1;;
  esac
  printf 'Verified %s: prefetchImports=%s %s\n' "$1" "$prefetch" "$loaded" >&2
fi
