# Vitest: module runner prefetch on remix-run/react-router-website

Measured 2026-12-03 in one session: cloud container, 4 vCPU, 15 GB RAM. Vitest ran on Node v24.22.3 (the project's
`.nvmrc`). Vite builds were made with Node v22.23.5.

## Setup

- Project: remix-run/react-router-website 8186f93, Vitest 4.1.4 (`@vitest/runner` 4.1.4), `happy-dom` environment.
  The project pins Vite 8.0.8. `pnpm install --frozen-lockfile` ran pnpm 11.4.0, the project's `packageManager`.
- Test subset: the whole suite, `vitest run` with the project's own config (15 files, 86 tests). It runs offline
  with no credentials, so no workaround was needed. `offline-fixtures.patch` from framework-pretransform was not used.
  No flaky tests: all 36 measured and warm-up runs passed 15/15 files and 86/86 tests.
- Builds (one worktree each; `pnpm install --frozen-lockfile` with pnpm 12.23.0, then
  `../../node_modules/.bin/rolldown --config rolldown.config.ts` in packages/vite):
  - A: vitejs/vite main 7ef42b1 (`/home/user/vite-a`).
  - A2: a second worktree and build of 7ef42b1 (`/home/user/vite-a2`). Its dist is byte-identical to A's. This is the
    A/A control.
  - B: P1 7dff772 (`wip/module-runner-prefetch-issue-order`) (`/home/user/vite-b`), plus the Vitest patch below.
    B's `module-runner.js` contains `prefetchImports`; A's and A2's don't.
- The project resolves one Vite package (`node_modules/.pnpm/vite@8.0.8_*/node_modules/vite`). `scripts/link.sh`
  replaces it with a symlink to the side's build, and `link.sh orig` restores it afterwards.
- Before every run, `scripts/ph.sh` checks the items below and exits on a mismatch. There were 0 mismatches in the
  measured runs.
  - The Vite dir that Vitest resolves and its commit.
  - `prefetchImports` is in that Vite's module runner (B only).
  - The 6 `staticImports` lines of the Vitest patch (B only; 0 on A and A2).
  - The fetch-timing patch is applied (all sides).
- Sides are rotated per round: round 0 is a warm-up and is discarded, then rounds 1-5. Vitest's own config is
  otherwise unchanged: default pool (forks), default workers. Pre-transform stays forced off, as Vitest does.

## Vitest 4.1.4 drops `staticImports`, so a patch is needed

- Even with the fs module cache off (the default), the forks pool writes every code result to a tmp file. It then
  returns `getCachedResult(result, tmp)` = `{ cached, file, id, tmp, url, invalidate }`, which drops the field.
  The worker spreads that result back into a fetch result (`{ code: readFileSync(tmp), ...result }`). So the field
  would survive if the main process kept it.
- `experimental.fsModuleCache` exists in 4.1.4. It is opt-in, and this project doesn't enable it. Its cache file
  metadata has no `staticImports`, and a cache hit rebuilds the result without it.
- `scripts/patch-vitest4-static-imports.mjs` is applied to B only. It makes 6 one-line additions in
  `dist/chunks/cli-api.*.js`:
  1. `getCachedResult` copies `staticImports` from Vite's result. This is the only change that matters for the
     default config.
  2. fs cache: the file metadata saves `staticImports` and reads it back.
  3. fs cache hit: the rebuilt `transformResult` gets `deps: cachedModule.staticImports`, and the result returns
     `staticImports`. A later hit in the same process (the `__vitestTmp` path) returns `transformResult.deps`.
- The prefetch runs. `verify/` holds a one-off check: B's `module-runner.js` was temporarily instrumented to log
  every URL that `prefetchImports` issues, then restored (sha256 checked).
  - B without the patch: 0 prefetches, cold and warm.
  - B with the patch: 108 prefetches (43 distinct URLs) per run, cold, first warm run (fills the cache) and second
    warm run (fs cache hits).

## Per-file phases: a measurement patch on all sides

Vitest 4.1.4 has no `setupFetchDuration` / `collectFetchDuration` (5.x has them), so `phase.mjs` can't split out
fetch wait. `scripts/patch-vitest4-fetch-timing.mjs` is applied identically to every side and only measures.

- The worker transport tracks the wall time during which at least one `rpc().fetch` is in flight (the union of
  intervals, not the sum of durations).
- `collectTests` stores it for the setup files and for the test-file import as `setupFetchDuration` and
  `collectFetchDuration`. It also stores the call counts.
- `scripts/phase.mjs` (copied, plus a fetch count) then computes:
  - load = setup + collect;
  - import = collect minus its fetch wait;
  - fetch wait = setup + collect fetch wait.
- Because these numbers are the in-flight union, the fetch-wait definition can differ from Vitest 5.1's numbers in
  `bench-data/vitest-pretransform`. Compare sides here only with each other.

## Cache states

- cold (`runs/cold`): the project's default. fsModuleCache is off, so every run transforms the whole graph.
- warm (`runs/warm`): `--experimental.fsModuleCache --experimental.fsModuleCachePath=<per-side dir>`. Each side's
  cache dir is filled by its warm-up run.

## Result

The suite is too small for wall time to show anything. The import part of load drops clearly; fetch wait gives back
more than half of that. Net load per file falls by about 11 ms cold and isn't established warm.

| state | side | wall s | load ms/file | import ms/file | fetch wait ms/file |
| ----- | ---- | ------ | ------------ | -------------- | ------------------ |
| cold  | A    | 4.15   | 137.6        | 50.6           | 35.4               |
| cold  | A2   | 4.24   | 137.8        | 51.6           | 36.6               |
| cold  | B    | 4.10   | 126.3        | 32.4           | 46.6               |
| warm  | A    | 3.99   | 110.9        | 51.0           | 13.2               |
| warm  | A2   | 4.01   | 113.4        | 49.7           | 14.4               |
| warm  | B    | 3.86   | 107.5        | 32.1           | 29.7               |

Paired per-round differences, r1-r5:

| state | pair | wall s                            | load ms/file                    | import ms/file                    | fetch wait ms/file                |
| ----- | ---- | --------------------------------- | ------------------------------- | --------------------------------- | --------------------------------- |
| cold  | A2-A | +0.24, +0.02, +0.08, -0.01, +0.09 | +13.7, +4.2, -3.0, -5.7, -8.3   | +8.0, -1.2, +3.5, -3.3, -1.9      | +2.4, +2.4, +1.3, +2.1, -2.0      |
| cold  | B-A  | -0.07, -0.18, -0.03, -0.07, +0.09 | -9.3, -5.2, -15.5, -16.4, -10.1 | -19.0, -15.6, -17.8, -18.3, -20.4 | +10.6, +10.1, +10.2, +8.4, +16.9  |
| warm  | A2-A | +0.01, +0.25, +0.02, -0.11, -0.05 | +6.3, +3.8, +6.0, -2.1, -1.5    | -3.6, -1.4, +6.6, -4.4, -3.7      | +2.7, +0.7, -1.6, +1.3, +2.8      |
| warm  | B-A  | -0.16, +0.09, +0.08, -0.36, -0.27 | -10.2, +6.2, +2.6, -6.5, -9.0   | -23.3, -17.0, -14.6, -18.9, -20.9 | +18.1, +16.7, +18.1, +14.3, +14.9 |

- Import per file: -18 to -19 ms in both states. Every round is beyond the A/A spread (A/A -4.4 to +8.0).
- Fetch wait per file: +11 ms cold, +16 ms warm. Every round is beyond the A/A spread. The waiting moves into the
  prefetch, as on vueuse and nuxt.
- Load per file:
  - cold: -11.3 ms mean, negative in 5 of 5 rounds, and 4 of 5 rounds below the A/A minimum (-8.3).
  - warm: -3.4 ms mean, mixed sign. Inside the noise.
- Wall time: cold -0.05 s, warm -0.12 s. Both are inside the A/A spread (-0.11 to +0.25 s). Not established.
  happy-dom setup (~270 ms/file) dominates the ~4 s runs.
- About 7.5 fetch RPCs per file, and the graph is small: 43 distinct prefetched URLs per run. That limits what the
  prefetch can overlap. B makes about 0.2 more fetch RPCs per file than A.

Full tables: `runs/{cold,warm}/summary.md`. Per-run records: `runs/*/results.jsonl`, `*.phase.json`, `*.log`.

## Reproduce

Scripts expect `/home/user/w-rr/{scripts,out,fsmc}` and `paths.env` (VT = Vitest dir, VR = @vitest/runner dir).

1. Apply `patch-vitest4-fetch-timing.mjs $VT $VR`.
2. Run `rounds.sh cold 0 5 A A2 B`, then `rounds.sh warm 0 5 A A2 B`.
3. Clean up: `link.sh orig`, then `--revert` both patches.
