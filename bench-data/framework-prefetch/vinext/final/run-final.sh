#!/bin/bash
# run-final.sh: apply the invoke timing patch to @cloudflare/vite-plugin's runner-worker (all sides),
# run M, N, NE on / (warm-up + 5 rounds), then restore the plugin file and Vite.
set -u
B=/home/user/bench
IDXJS=$(echo $B/app/node_modules/.pnpm/@cloudflare+vite-plugin@1.70.1*/node_modules/@cloudflare/vite-plugin/dist/workers/runner-worker/index.js)
cp $B/inv/runner-worker-index.orig.js $IDXJS.new
patch -s $IDXJS.new < /home/user/vite/bench-data/framework-prefetch/vinext/investigation/runner-worker-invoke-timing.patch
grep -q bench-invoke $IDXJS.new || { echo patch failed; exit 1; }
mv -f $IDXJS.new $IDXJS   # new inode: the original is hardlinked into the pnpm store
$B/final/rounds-final.sh $B/final/out 0 5 5199 M,N,NE /
cp -p $B/inv/runner-worker-index.orig.js $IDXJS.new && mv -f $IDXJS.new $IDXJS
$B/final/link.sh orig
grep -c bench-invoke $IDXJS
