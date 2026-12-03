#!/bin/bash
# usage: link.sh <M|M2|MP|P|PP|orig>
# Points every pnpm-resolved Vite package of the app at the side's build, and replaces
# @cloudflare/vite-plugin's workerd runner (dist/workers/runner-worker/module-runner.js, a
# re-bundle of Vite 8.3.4's runner) with the build's dist/node/module-runner.js.
# MP uses the M build and PP the P build; pre-transform is set by the wrapper config (BENCH_PT=1).
# Prints one JSON line of what it verified.
set -euo pipefail
B=/home/user/bench
APP=$B/app
case $1 in M|M2|P|F|orig) build=$1;; MP) build=M;; PP) build=P;; FP) build=F;; *) exit 1;; esac
shopt -s nullglob
packages=("$APP"/node_modules/.pnpm/vite@*/node_modules)
[ "${#packages[@]}" -ge 1 ] || { echo 'No Vite package resolutions' >&2; exit 1; }
runners=("$APP"/node_modules/.pnpm/@cloudflare+vite-plugin@*/node_modules/@cloudflare/vite-plugin/dist/workers/runner-worker/module-runner.js)
[ "${#runners[@]}" -ge 1 ] || { echo 'No Cloudflare runner' >&2; exit 1; }
target="$B/vite-$build/packages/vite"
# the build's dist/node/module-runner.js re-bundled with rolldown/experimental/runtime inlined
# (workerd loads the runner as a single module and cannot resolve that import)
bundle="$B/rebundle/module-runner-$build.js"
for dir in "${packages[@]}"; do
  d="$dir/vite"
  if [ "$1" = orig ]; then
    if [ -d "$d.orig" ]; then
      [ ! -e "$d" ] || [ -L "$d" ] || exit 1
      [ ! -L "$d" ] || unlink "$d"
      mv "$d.orig" "$d"
    fi
  else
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
for r in "${runners[@]}"; do
  if [ "$1" = orig ]; then
    [ ! -e "$r.orig" ] || mv -f "$r.orig" "$r"
  else
    [ -e "$r.orig" ] || cp -p "$r" "$r.orig"
    # rm first: the file may be hardlinked into the pnpm store
    rm -f "$r"; cp "$bundle" "$r"
    cmp -s "$r" "$bundle" || exit 1
  fi
done
[ "$1" != orig ] || { echo '{"restored":true}'; exit 0; }
# what the app actually loads
loaded=$(cd "$APP" && node -e 'console.log(require("fs").realpathSync(require.resolve("vite")))')
[ "$loaded" = "$target/dist/node/index.js" ] || { echo "Unexpected Vite: $loaded" >&2; exit 1; }
vinextVite=$(node -e 'console.log(require("fs").realpathSync(require.resolve("vite",{paths:[require("fs").realpathSync(process.argv[1])]})))' "$APP/node_modules/vinext")
[ "$vinextVite" = "$target/dist/node/index.js" ] || { echo "Unexpected vinext Vite: $vinextVite" >&2; exit 1; }
cfVite=$(node -e 'console.log(require("fs").realpathSync(require.resolve("vite",{paths:[process.argv[1]]})))' "${runners[0]%/dist/*}")
[ "$cfVite" = "$target/dist/node/index.js" ] || { echo "Unexpected cf-plugin Vite: $cfVite" >&2; exit 1; }
prefetch=0; grep -q -w prefetchImports "$target/dist/node/module-runner.js" && grep -q -w prefetchImports "$bundle" && prefetch=1
rp=0; grep -q -w prefetchImports "${runners[0]}" && rp=1
case "$1:$prefetch:$rp" in M:0:0|M2:0:0|MP:0:0|P:1:1|PP:1:1|F:1:1|FP:1:1) ;; *) echo "Unexpected prefetchImports=$prefetch/$rp" >&2; exit 1;; esac
sha=$(md5sum "${runners[0]}" | cut -d" " -f1)
head=$(git -C "$B/vite-$build" rev-parse --short HEAD)
ver=$(node -p "require('$target/package.json').version")
echo "{\"vite\":\"$loaded\",\"vite_version\":\"$ver\",\"vite_head\":\"$head\",\"prefetch\":$prefetch,\"cf_runner_md5\":\"$sha\",\"cf_runner_prefetch\":$rp}"
