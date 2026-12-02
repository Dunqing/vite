# Synthetic 1,000-module SSR graph (module runner prefetch)

Graph: `node gen.mjs <dir> 1000` (seeded; each TS module imports up to 3 later modules, entry imports the first 10; 2,745 import edges).
Run: `rounds.sh 8 <graph> a-1000.jsonl` — 8 rounds, variant order rotated per round, one fresh Node process per measurement.

- base / base-AA: vitejs/vite main 342ad04 (`rolldown --config rolldown.config.ts` build), two identical sides as the A/A control.
- patched: Dunqing/vite feat/module-runner-prefetch 69a00a8 (same build command).
- patched-off: same build, `prefetch: false`.
- inproc: `createServerModuleRunner(env, { hmr: false })` in the server process (ssrLoadModule's setup).
- worker: a `ModuleRunner` with `hmr: false` in a worker thread, `fetchModule` over postMessage (Vitest's setup).
- cold: first load on a fresh server (transforms included). warm: a second fresh runner on the same server (transforms cached).

Node 22, 4 vCPU cloud container. Results: summary.md, raw: a-1000.jsonl.
`patch-vitest-static-imports.mjs` is the Vitest-side passthrough used for the Vitest measurements (Vitest's fs module cache rebuilds fetch results and drops `staticImports`).
