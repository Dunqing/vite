# Per-client compile cost: local benchmarks

Measured 2026-12-10 on Dunqing/rolldown `1f268ae3` with a release binding, Node v24.22.3, in a 4 vCPU cloud container. Each "test file" is a fresh dev-engine client, as in Vitest with `isolate: true`. A visit runs `registerClient`, `compileEntry` on the file's lazy proxy, and `notifyPayloadDelivered`, then `removeClient`. Round 0 is the first visit, which scans the route. Later rounds are repeat visits by new clients, which only render.

- `bench.mjs <rolldownPkg> [files] [own] [shared] [rounds] [big]`: a synthetic graph. Each test file has a chain of `own` modules on a shared chain of `shared` modules, plus a `setup.js` compiled before every test file. `big` adds unrelated modules that the entry imports statically, to grow the graph.
- `real.mjs <rolldownPkg> <srcDir> [rounds] [concurrency] [limit]`: every `.ts` file under `srcDir` is an entry (`packages/rolldown/src` here: 109 entries, about 9 modules each). A counting JS plugin reports hook calls per round. `DELAY_MS=<n>` busy-waits `n` ms in its `transform` to stand in for Vite's JS plugins. `concurrency` runs that many clients at once.

## Step-1 numbers (`1f268ae3`, mean ms per visit)

| Workload                                         | First visit | Repeat visit (new client) |
| ------------------------------------------------ | ----------- | ------------------------- |
| bench.mjs, 6-module file                         | 1.9–3.2     | 0.34–0.39                 |
| bench.mjs, 155-module chain                      | 31–37       | 2.1                       |
| real.mjs, conc 1                                 | 2.3–2.9     | 0.77–0.88                 |
| real.mjs, conc 1, small files (< 20 modules)     | 1.1–1.7     | 0.46–0.5                  |
| real.mjs, `DELAY_MS=1`, conc 1, small files      | 2.1         | 0.45                      |
| real.mjs, `DELAY_MS=1`, conc 4, small files      | 9.5         | 1.9                       |

- `registerClient` takes 0.05 ms.
- Transforms are not repeated per client. In round 0, load and transform ran 111 times each for 109 entries, and resolveId ran 304 times. Repeat rounds made no plugin calls.
- Growing the graph by 8,000 unrelated modules adds 0–2.4 ms to a first visit, depending on the run.
- With 4 concurrent clients, the extra time on small files is lock wait. On the lock-timing build (`162eec02`), `real.mjs` with `DELAY_MS=1` at concurrency 4 gave these means: first visits waited 9.5 ms and held the lock 3.3 ms (scan 2.5, render 0.8); repeat visits waited 1.65 ms and held it 0.72 ms.
