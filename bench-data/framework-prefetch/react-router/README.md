# React Router: module runner prefetch (P1) on remix-run/react-router-website

2026-12-03, 4 vCPU cloud container, Node 24.22.3, nothing else running during the rounds.

- App: remix-run/react-router-website at 8186f93, React Router 8.5.0 (`@react-router/dev` 8.5.0), server code in
  process through Vite's module runner (`ssr` environment). The app pins Vite 8.0.8; here every Vite it resolves is
  linked to the builds below (8.4.1). It ran unchanged on main's build.
- Docs from a local `remix-run/react-router` clone at e6d2074 (`LOCAL_REPO_RELATIVE_PATH=../react-router`).
- `pnpm install --frozen-lockfile` with pnpm 11.4.0 (the app's `packageManager`).
- Pages: `/` and `/local/home`, as in `../../framework-pretransform/react-router/`.

## Builds (Dunqing/vite)

| Side | Build                                                  | `prefetchImports` in `dist/node/module-runner.js` | Pre-transform |
| ---- | ------------------------------------------------------ | ------------------------------------------------- | ------------- |
| M    | 7ef42b1 (vitejs/vite main)                             | no                                                | off           |
| M2   | 7ef42b1, a second worktree and build (A/A control)     | no                                                | off           |
| MP   | M's build                                              | no                                                | on            |
| P    | 7dff772 (`wip/module-runner-prefetch-issue-order`, P1) | yes                                               | off           |
| PP   | P's build                                              | yes                                               | on            |

7dff772 is 7ef42b1 plus two commits: b8094e0 (fetch static imports ahead of evaluation) and 7dff772 (use another
import's fetched-ahead results only if fetched after it started). Each built with `pnpm install --frozen-lockfile`
(pnpm 12.23.0) and `../../node_modules/.bin/rolldown --config rolldown.config.ts` in `packages/vite`.
Pre-transform on = `server.preTransformRequests: true` through the wrapper config (`BENCH_PT=1`).

## Method

`harness/` is `../../framework-pretransform/` adapted to five sides:

- `link.sh` points every `node_modules/.pnpm/vite@*/node_modules/vite` at the side's build (as
  `../../svelte.dev-pretransform/link.sh`) and checks that the app and `@react-router/dev` resolve that build and
  that `prefetchImports` is present exactly for P/PP. `rounds.sh` restores the originals on exit.
- Per sample the dev server itself reports (`/__bench`) the realpath of the Vite bin it runs, whether its
  module runner has `prefetchImports`, and per-environment `preTransformRequests`; `summ.mjs` drops samples that
  don't match their side (none did).
- Rounds 0-5, sides rotated per round, round 0 discarded. Fresh `vite dev` per sample; cold = first request; peak RSS
  = VmHWM summed over the process tree. Transforms and `fetchModule` calls counted per environment.
- Env: `SESSION_SECRET=bench SOURCE_REPO=remix-run/react-router LOCAL_REPO_RELATIVE_PATH=../react-router BENCH_OFFLINE=1`.

Workarounds:

- `../../framework-pretransform/react-router/offline-fixtures.patch` (opt-in with `BENCH_OFFLINE=1`) stubs the
  GitHub release list and npm/GitHub stats fetches. No GitHub token used.
- `SOURCE_REPO` must be set (the earlier README omits it); without it every page is a 500.
- **A dep-optimizer cache per build** (`BENCH_CACHE_DIR=node_modules/.vite-<M|M2|P>`). With one shared cache, the
  client dep optimizer logged "Re-optimizing dependencies because vite config has changed" on 24 of 30 `/` samples:
  every time the linked build differed from the previous sample's (MP after M kept it, PP after P kept it). That
  added ~180 MiB peak RSS (~560 vs ~380 MiB) and optimizer work during `/`. That first run is kept as
  `results-shared-cache.jsonl` / `summary-shared-cache.txt` / `logs-shared-cache.tgz` and is not used for conclusions.
  In the kept run no sample re-optimized.

## Results (rounds 1-5; `summary.txt`)

All 60 responses 200; response size identical on every side (`/` 14,557 bytes, `/local/home` 184,889). No error or
"Pre-transform error" lines in any log.

| Page          | M cold (ms) | M2/M                | MP/M                | P/M                 | PP/M                | beyond A/A: MP, P, PP |
| ------------- | ----------- | ------------------- | ------------------- | ------------------- | ------------------- | --------------------- |
| `/`           | 706         | 1.217 (0.874-1.334) | 1.004 (0.983-1.332) | 0.899 (0.697-1.224) | 1.256 (1.121-1.320) | 0/5, 2/5, 0/5         |
| `/local/home` | 1456        | 0.928 (0.836-1.193) | 0.935 (0.699-1.154) | 0.801 (0.640-1.204) | 0.945 (0.743-1.144) | 3/5, 4/5, 2/5         |

Cold medians per side, ms: `/` M 706, M2 862, MP 809, P 588, PP 887; `/local/home` M 1456, M2 1393, MP 1378, P 1261,
PP 1465. Per-round ratios are noisy here: the A/A median is 1.22 on `/`.

- Ready / M: `/` M2 1.150, MP 1.008, P 1.041, PP 1.045; `/local/home` M2 1.024, MP 0.910, P 0.875, PP 1.134 (noise).
- Peak RSS / M: `/` M2 0.997, MP 1.019, P 1.026, PP 1.011; `/local/home` M2 1.002, MP 1.021, P 0.995, PP 1.023
  (~375-437 MiB).
- `fetchModule` calls (`ssr`): `/` M, M2, MP 234; P 210-214; PP 210-211. `/local/home` M, M2, MP 247; P 223-227;
  PP 224-225. Transforms: `ssr` 70 and 71 on every side.

Reading: the app is too small to show a clear gain (~70 SSR transforms). P has the lowest median on both pages and
beats the A/A spread in 2/5 and 4/5 rounds, but its ranges overlap M's. Combining with pre-transform (PP) shows no
gain. The prefetch costs nothing measurable: same transforms, ~10% fewer `fetchModule` calls, RSS within +3%.
