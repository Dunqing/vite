# Synthetic 1,000-module graph: main vs 69a00a8 vs bb7b803

Graph and run.mjs from wip/module-runner-prefetch-data synthetic/ (`node gen.mjs <dir> 1000`).
4 interleaved rounds (`rounds3.sh 4 <graph> r3.jsonl`), variant order rotated per round, one fresh Node process per measurement, `hmr: false`, prefetch on.

- main-342ad04: vitejs/vite main 342ad04
- prev-69a00a8: feat/module-runner-prefetch before the boolean option and per-import scoping
- new-bb7b803: squashed feat/module-runner-prefetch (boolean option, results scoped to the import that fetched them)
  Builds: `rolldown --config rolldown.config.ts` in each checkout. Node 22, 4 vCPU cloud container.

Paired new - prev per round (ms): inproc cold -88, -86, 281, 91; warm 38, -22, 60, -77; worker cold 154, 76, -159, 82; warm 32, 112, -56, 21.
