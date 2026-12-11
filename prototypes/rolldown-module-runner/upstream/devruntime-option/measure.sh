#!/usr/bin/env bash
# Size of Rolldown's page runtime (runtime-extra-dev-common.js) before and after a scratch move of
# module-runner.js's environment-neutral members into it. Nothing is written to the Rolldown checkout.
# Usage: measure.sh <rolldown checkout at ea1598b8> <dir with node_modules/.bin/esbuild (0.24.2)>
set -euo pipefail
RD=$1; TOOLS=$2; HERE=$(cd "$(dirname "$0")" && pwd); W=$(mktemp -d); cd "$W"
RT=$RD/crates/rolldown_plugin_hmr/src/runtime
node "$HERE/split.mjs" "$RT/module-runner.js" > split.txt   # writes a.js (neutral) and ah.js (+ host-only)
node "$HERE/patch.mjs"                                      # drops the Node-only lines inside those members
for v in base a ah; do
  cp "$RT/runtime-extra-dev-common.js" $v.js.in
  if [ $v != base ]; then
    { printf '\nconst ENTRY_KEY = "rolldown-module-runner-entry";\nexport class DevRuntimeMoved extends DevRuntime {\n'; cat $v.patched.js; printf '\n}\n'; } >> $v.js.in
  fi
  { echo 'var __toESM,__toCommonJS,__exportAll,__reExport;'; cat $v.js.in; } > $v.in.js
  "$TOOLS/node_modules/.bin/esbuild" $v.in.js --minify --format=esm --target=es2022 --log-level=error > $v.min.js
  printf '%-4s min=%d gzip9=%d brotli=%d\n' $v $(wc -c < $v.min.js) $(gzip -9c $v.min.js | wc -c) \
    $(node -e "process.stdout.write(String(require('zlib').brotliCompressSync(require('fs').readFileSync('$v.min.js')).length))")
done
tail -1 split.txt >/dev/null; rm -rf "$W"
