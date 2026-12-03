# solid-docs: module runner prefetch vs SSR pre-transform

2026-12-03, 4 vCPU cloud container, Node 24.22.3. Same app and setup as `../../framework-pretransform/solid/`.

- App: solidjs/solid-docs at 6c3aad6. SolidStart 2.0.0, Nitro 3.0.260610-beta (`nitro/vite`, default `node-worker`
  dev runner: the SSR app runs in a worker thread through a Vite `ModuleRunner`), `@kobalte/solidbase` 0.6.13. The
  app pins Vite 8.2.4. pnpm 11.20.0 (pinned), `pnpm install --frozen-lockfile`. No source changes.
- Builds of Dunqing/vite, built with `pnpm install --frozen-lockfile` (pnpm 12.23.0), then
  `../../node_modules/.bin/rolldown --config rolldown.config.ts` in `packages/vite`:
  - M and M2: 7ef42b1 (vitejs/vite main, 8.4.x), two separate worktrees and builds. M2 is the A/A control.
  - P: 7dff772 (`wip/module-runner-prefetch-issue-order`): main plus b8094e0 (the module runner fetches a module's
    static imports ahead of evaluation; `fetchModule` returns `staticImports`) and 7dff772 (a fix on top of it).
    `dist/node/module-runner.js` contains `prefetchImports` in P and not in M/M2.
- Sides: M, M2, MP (M + pre-transform), P, PP (P + pre-transform), rotated per round. Pre-transform =
  `server.preTransformRequests: true` through the wrapper config (`BENCH_PT=1`), as in the earlier run.
- Pages: `/` and `/concepts/signals`. Round 0 is a discarded warm-up; rounds 1-5 are kept. Fresh dev server per sample.

## Linking and verification

`link.sh <side>` replaces every `node_modules/.pnpm/vite@*/node_modules/vite` (one here, 8.2.4) with a symlink to
the side's `packages/vite` and checks `prefetchImports`. Nitro's dev worker imports `vite/module-runner` itself
(`nitro/dist/runtime/internal/vite/dev-worker.mjs`); it resolves through the same symlink, so Nitro does not bundle
its own runner and no extra swap was needed. Per sample, `resolve-log.mjs` (preloaded via `NODE_OPTIONS=--import`)
records the real path of every `vite` and `vite/module-runner` import in the main thread and in Nitro's worker;
`vite_ok` in each row is true only if both were seen and all resolved inside that side's build. It is true in all
240 rows. The originals were restored at the end.

## Workarounds

- `BENCH_RETRY_UNAVAILABLE=1`: Nitro imports the SSR entry right after "ready", and an early request fails with
  500 `Vite environment "ssr" is unavailable` after its 100-1600 ms backoff. Cold = time until the first other
  response (`cold_retries` counts the retries), so immediate cold times are quantized by that backoff.
- `BENCH_DELAY_MS=10000` (`results-delay10s.jsonl`): the first request comes 10 s after "ready", once the entry is
  loaded, so only page rendering is timed.
- One dep-optimizer cache per side (`cacheDir: node_modules/.vite-bench-<side>` in the wrapper config). The first
  immediate run shared one cache, and switching builds made Vite log `(client) Re-optimizing dependencies because
  vite config has changed` in 24 of 60 samples. That run is kept as `results-shared-cache.jsonl` (plus 8 rows of
  the delay run it was stopped in) and is superseded. With per-side caches no re-optimization occurred.

## Results (per-side cache dirs, rounds 1-5)

Ratios are paired per round vs M: median (min-max), and "beyond A/A" counts the rounds where the side is faster than
M by more than |M2/M - 1| in that round.

| Page, run                  | M cold (ms) | M2/M                | MP/M                     | P/M                      | PP/M                     |
| -------------------------- | ----------- | ------------------- | ------------------------ | ------------------------ | ------------------------ |
| `/` immediate              | 6031        | 0.994 (0.871-1.139) | 0.668 (0.603-0.812), 5/5 | 0.641 (0.589-0.693), 5/5 | 0.666 (0.555-0.698), 5/5 |
| `/concepts/signals` immed. | 6250        | 1.000 (0.893-1.063) | 0.741 (0.611-0.853), 5/5 | 0.711 (0.588-0.736), 5/5 | 0.706 (0.634-0.815), 5/5 |
| `/` 10 s delay             | 399         | 1.026 (0.920-1.294) | 1.101 (0.776-1.322), 1/5 | 1.238 (0.857-1.459), 1/5 | 1.192 (0.874-1.476), 2/5 |
| `/concepts/signals` delay  | 849         | 0.903 (0.802-1.086) | 1.121 (0.926-1.192), 0/5 | 0.962 (0.804-1.015), 1/5 | 1.018 (0.943-1.449), 0/5 |

- Immediate: prefetch alone (P) and pre-transform alone (MP) both cut the time to the first page by ~30%; combining
  them (PP) adds nothing measurable (PP/MP 0.990 and 0.955, PP/P 1.025 and 1.021). P's medians are lowest, but its
  ranges overlap MP's and the cold times are quantized by Nitro's backoff (retries over 5 rounds x 2 pages: M 9,
  M2 9, MP 4, P 5, PP 4).
- 10 s delay: no side beats the A/A spread consistently. Once the SSR entry (which imports every route) is loaded,
  neither prefetch nor pre-transform speeds up rendering a page. The gain is in loading the entry.
- Ready time: within noise (median ratios 0.97-1.15; A/A 0.95-1.05).
- Peak RSS (process tree): M ~700-720 MiB. Immediate: MP 1.027 / 1.040, P 1.017 / 0.985, PP 1.059 / 1.020;
  delay: MP 1.004 / 1.040, P 1.001 / 1.038, PP 1.011 / 1.123; A/A 0.999-1.086.
- Transforms: SSR 242 on M, M2 and P; 244 on MP and PP (the two `@solidjs/start` client modules reached through the
  `?assets` manifest, as before); nitro 54 everywhere. Prefetch adds no transforms.
- `fetchModule` calls (ssr / nitro): M and M2 1642 / 79-82 on `/`, 1639 on `/concepts/signals`; MP 1615 / 79,
  1611-1612; P 1472-1531 / 77-78; PP 1446-1510 / 77-79. The prefetch issues fewer calls than main.
- Errors: the only error lines are Nitro's 503 `Vite environment "ssr" is unavailable` retries (22 in the immediate
  logs, round 0 included; none in the delay logs). No `Pre-transform error` lines.

Full per-side numbers: `summary.txt`. Logs (including `*.resolve.txt` per sample): `logs.tgz`.

## Files

`rounds.sh <outdir> <first> <last>` (env `BENCH_DELAY_MS`), `run-one.mjs`, `bench.vite.config.ts.tmpl`,
`resolve-log.mjs`, `link.sh`, `summ.mjs`. Paths assume `/home/user/bench/{app,vite-M,vite-M2,vite-P}`
(`BENCH_ROOT` overrides).
