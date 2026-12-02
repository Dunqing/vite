# Synthetic 1,000-module graph: main vs 69a00a8 vs bb7b803

Graph and run.mjs from wip/module-runner-prefetch-data synthetic/ (`node gen.mjs <dir> 1000`).
4 interleaved rounds (`rounds3.sh 4 <graph> r3.jsonl`), variant order rotated per round, one fresh Node process per measurement, `hmr: false`, prefetch on.

- main-342ad04: vitejs/vite main 342ad04
- prev-69a00a8: feat/module-runner-prefetch before the boolean option and per-import scoping
- new-bb7b803: squashed feat/module-runner-prefetch (boolean option, results scoped to the import that fetched them)
  Builds: `rolldown --config rolldown.config.ts` in each checkout. Node 22, 4 vCPU cloud container.

Paired new - prev per round (ms): inproc cold -88, -86, 281, 91; warm 38, -22, 60, -77; worker cold 154, 76, -159, 82; warm 32, 112, -56, 21.

## ssrLoadModule and single-CPU runs (e1a4965, same code as bb7b803)

- ssrload.txt: `node run-ssrload.mjs <vite package dir> <graph>`, `server.ssrLoadModule('/src/entry.ts')` cold, 6 rounds alternating order. main 342ad04 median 2490 ms (2331-2941), e1a4965 median 1290 ms (1181-1447); fetchModule calls 2745 vs about 2490; same `check` value.
- taskset1.txt: run.mjs pinned with `taskset -c 0`, 4 rounds. Medians: inproc cold 1909 -> 1364 ms, worker cold 1966 -> 1348 ms, inproc warm 282 -> 268 ms, worker warm 253 -> 223 ms.
