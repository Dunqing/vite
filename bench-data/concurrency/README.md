# Prefetch concurrency limit, synthetic 1,000-module graph

feat/module-runner-prefetch 5836057 build with the limit (16) patched in dist/node/module-runner.js to 4, 8, 32, 64 and 100000 (unlimited), vs main 342ad04. run.mjs/graph from ../final (gen.mjs 1000). 4 rounds, variant order rotated, fresh process per measurement, in process and in a worker. Summary: summary.md.
