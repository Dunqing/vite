#!/bin/bash
# usage: link.sh <M|M2|MP|P|PP|F|FP|orig>
# Points every pnpm-resolved Vite package at the side's build (MP uses M's, PP uses P's) and replaces
# @cloudflare/vite-plugin's workerd runner (dist/workers/runner-worker/module-runner.js) with that
# build's dist/node/module-runner.js. `orig` restores both. Verifies the swap and prints a JSON line.
set -euo pipefail
B=/home/user/bench
APP=$B/app
case $1 in M|M2|P|F) build=$1;; orig) build=M;; MP) build=M;; PP) build=P;; FP) build=F;; *) exit 1;; esac
# RUNNER: the file copied into workerd. Default: the build's dist/node/module-runner.js. BENCH_REBUNDLE=1:
# that file re-bundled with rolldown/experimental/runtime inlined ($B/runner-<build>.workerd.js).
RUNNER=$B/vite-$build/packages/vite/dist/node/module-runner.js
[ "${BENCH_REBUNDLE:-0}" != 1 ] || RUNNER=$B/runner-$build.workerd.js
shopt -s nullglob
packages=("$APP"/node_modules/.pnpm/vite@*/node_modules)
runners=("$APP"/node_modules/.pnpm/@cloudflare+vite-plugin@*/node_modules/@cloudflare/vite-plugin/dist/workers/runner-worker/module-runner.js)
[ "${#packages[@]}" -ge 1 ] && [ "${#runners[@]}" -ge 1 ] || { echo 'missing Vite or CF plugin' >&2; exit 1; }
for dir in "${packages[@]}"; do
  d="$dir/vite"
  if [ "$1" = orig ]; then
    if [ -d "$d.orig" ]; then
      [ ! -e "$d" ] || [ -L "$d" ] || exit 1
      [ ! -L "$d" ] || unlink "$d"
      mv "$d.orig" "$d"
    fi
  else
    target="$B/vite-$build/packages/vite"
    if [ ! -e "$d.orig" ]; then [ -d "$d" ] && [ ! -L "$d" ] || exit 1; mv "$d" "$d.orig"; fi
    [ ! -e "$d" ] || [ -L "$d" ] || exit 1
    [ ! -L "$d" ] || unlink "$d"
    ln -s "$target" "$d"
    [ "$(cd "$d" && pwd -P)" = "$target" ] || exit 1
  fi
done
for r in "${runners[@]}"; do
  if [ "$1" = orig ]; then
    [ ! -f "$r.orig" ] || mv -f "$r.orig" "$r"
  else
    [ -f "$r.orig" ] || cp -p "$r" "$r.orig"
    cp "$RUNNER" "$r"
    cmp -s "$r" "$RUNNER" || exit 1
  fi
done
if [ "$1" = orig ]; then echo 'restored' >&2; exit 0; fi
loaded=$(node -p 'require.resolve("vite", { paths: [process.argv[1]] })' "$APP")
[ "$loaded" = "$target/dist/node/index.js" ] || { echo "Unexpected Vite: $loaded" >&2; exit 1; }
pf() { grep -q -w prefetchImports "$1" && echo 1 || echo 0; }
p_vite=$(pf "$(dirname "$loaded")/module-runner.js"); p_cf=$(pf "${runners[0]}")
case "$1:$p_vite:$p_cf" in M:0:0|M2:0:0|MP:0:0|P:1:1|PP:1:1|F:1:1|FP:1:1) ;; *) echo "Unexpected prefetchImports vite=$p_vite cf=$p_cf" >&2; exit 1;; esac
printf '{"build":"%s","vite":"%s","cf_runner_md5":"%s","prefetch":%s}\n' "$build" "$loaded" "$(md5sum < "${runners[0]}" | cut -c1-12)" "$p_cf"
