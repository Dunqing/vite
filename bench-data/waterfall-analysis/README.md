# Data for analysis/module-loading-waterfall.md

Measured 2026-12-03 in one cloud container (4 vCPU, 15 GB). Builds: `rolldown --config rolldown.config.ts` in one worktree each.

| Name       | Commit  | Notes                                    |
| ---------- | ------- | ---------------------------------------- |
| main       | 7ef42b1 | vitejs/vite main                         |
| main2 / M2 | 7ef42b1 | separate worktree and build, A/A control |
| E          | e06f75a | previous branch head                     |
| B / b80    | b8094e0 | current feat/module-runner-prefetch      |
| P / p1     | 7dff772 | wip/module-runner-prefetch-issue-order   |

"pre", MP and p1pre set `environments.ssr.dev.preTransformRequests: true`.

- `synthetic/`: Node 22.23.5. Graph from `gen.mjs <dir> 1000`.
  - `rounds-syn.sh 5 syn.jsonl` runs every side in a fresh process per measurement, sides rotated per round, in process and in a worker, with one entry and with 3 concurrent entries (`m0,m1,m2`).
    - _cold_: a fresh server.
    - _warm_: a fresh runner, transforms cached.
    - _local_: a fresh in-process runner whose transport answers from the warm run's recorded results.
  - `run-conc.mjs` is the concurrent-import fetch count check.
  - `rounds-batch.sh 5 batch.jsonl` runs the worker case with invokes coalesced per microtask (`worker-batch.mjs`) and replies per tick.
  - Summaries: `summ-syn.mjs`.
- `svelte.dev/`: Node 24.23.0, sveltejs/svelte.dev 7fb7bc77 installed with pnpm 12.23.0 `--frozen-lockfile`. Harness from `../svelte.dev-pretransform`, extended:
  - sides M, M2, MP, E, B, P;
  - fetchModule calls split into full and `{cache:true}`, and time with a call in flight;
  - a "rerun" request after clearing the runner's evaluated modules.
  - The generated `donors`/`contributors` `.js` (3-item array) and `.jpg` (`static/images/twitter-thumbnail.jpg`) are stand-ins.
  - Warm-up round 0 (discarded; its first sample includes a one-time 20 s image conversion), then rounds 1–5.
  - 120 samples, all HTTP 200, 2 distinct page bodies after normalizing timestamps.
  - `runs/summary.md` from `summ2.mjs`.
- `browser/`: Chromium (Playwright). The same 1,000-module graph with an `index.html`, cold load to the `load` event, pre-transform off/on, main / main2 / p1, 3 rounds.
- `stale-read/stale.mjs <vite package dir>`: with `KEEP_X=1`, an import started after an edit reads `d`. main 2, e06f75a 2, b8094e0 1, P1 2.
