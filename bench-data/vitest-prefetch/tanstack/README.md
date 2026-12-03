# Vitest: module runner prefetch on tanstack.com

Measured 2026-12-03 in one session: cloud container, 4 vCPU, 15 GB RAM, Node v22.23.5.

## Result

The prefetch runs, test results are unchanged, and load per test file drops slightly: −5.8 ms with the fs module cache off (the project default) and −6.6 ms warm. That is about 2–3% of load, inside the A/A spread in 9 of 10 rounds. Wall time doesn't change measurably (−0.00 s and −0.28 s; A/A spread about ±1.5 s).

- With the prefetch, imports wait on fetches that are already in flight, so "import" drops by 94 ms/file and "fetch wait" rises by 88 ms/file. That fetch wait is now in-flight time overlapping evaluation, so the import/fetch-wait split isn't comparable between sides. Use load as the net figure.
- The gain is small because this suite's graphs are shallow: about 11 fetch RPCs per test file (node environment, most dependencies externalized). Load per file (250–270 ms) is mostly evaluating externalized dependencies, which the prefetch doesn't touch. On nuxt and vueuse (Vitest 5.1), the same prefetch saved 22–41 ms/file.
- Fetch RPCs per file are identical on A and B: the prefetch adds no server requests.

## Setup

- Project: TanStack/tanstack.com at 668a8e5. Vitest 4.1.11 (`^4.1.11`) with @vitest/runner 4.1.11. The project's own Vite is 8.0.16. Installed with `setup-repo` (`pnpm install --frozen-lockfile`, pnpm 11.1.0 as pinned).
- Suite: `test:chat`, i.e. `vitest run --config vitest.chat.config.ts`. It covers harness-tests/core: 238 files, node environment, `maxWorkers: 4` from the config, default forks pool. The config is unchanged; the only CLI flags added are the reporters and, in the warm state, the fs-cache flags.
  - The ~460 test files the brief mentions break down as: these 238; 36 in harness-tests/pending-runtime (`test:chat-runtime`); 178 under `tests/`; and a few in `desktop/`. `tests/` and `desktop/` use `node:test` (`tsx --test`, `node --test`), not Vitest. There is no default Vitest config; plain `vitest run` isn't a project script.
  - `test:chat-runtime` was left out because it needs a local Postgres. Every file starts with `new URL(process.env.DATABASE_URL)`, and all 36 files fail without one (`verify/baseline-vite-8.0.16-chat-runtime.log`).
  - Stable failure: `harness-tests/core/builder-project-snapshot-read.test.ts` has 3 tests that time out at 5000 ms. They time out in every run on every side, with the project's own Vite 8.0.16 (`verify/baseline-vite-8.0.16-chat.log`), and also when the file runs alone. The other 236 files pass and 1 is skipped. Per run: 1 failed | 236 passed | 1 skipped (238) files, 3 failed | 2276 passed | 6 skipped tests. The failing set is identical in all 36 runs. The file is kept in the phase means, since it behaves the same on every side. No flaky tests were seen.
- Vite builds (`pnpm install --frozen-lockfile` with pnpm 12.23.0, then `../../node_modules/.bin/rolldown --config rolldown.config.ts` in packages/vite):
  - A: 7ef42b1 (vitejs/vite main), /home/user/vite-a;
  - A2: 7ef42b1, a separate worktree and build (dist byte-identical to A), the A/A control;
  - B: P1 7dff772 = 7ef42b1 + b8094e0 (prefetch) + 7dff772 (fetch-order fix), /home/user/vite-p.
    `dist/node/module-runner.js` contains `prefetchImports` on B (3 matches) and not on A/A2.
- Linking: `scripts/link.sh` replaces the project's only Vite resolution (`node_modules/.pnpm/vite@8.0.16…/node_modules/vite`) with a symlink to the side's build. The original is restored at the end. Main's 8.4.x build runs this Vitest 4.1 suite with no errors.
- Checks before every run (`scripts/ph.sh` exits on a mismatch; no run failed a check):
  - the Vite dir that Vitest resolves, and its commit;
  - `prefetchImports` in the `vite/module-runner` that Vitest resolves;
  - 6 `staticImports` lines in Vitest's dist on B and 0 on A/A2;
  - the 2 fetch-timing markers on every side.
- Sides were rotated each round. Round 0 (w0) is a discarded warm-up; rounds r1–r5 are measured.

## Vitest patches

1. **`scripts/patch-vitest4-static-imports.mjs`** (B only) passes Vite's `staticImports` through. Vitest 4.1 drops the field even with the fs cache off: with the default forks pool, every code result is rebuilt as `{ cached: true, tmp }` by `getCachedResult`. The worker spreads the result back (`{ code: readFileSync(tmp), ...result }`), so only the main process needs patching. The patch makes 6 one-line additions in `dist/chunks/cli-api.*.js`:
   - `getCachedResult` copies `result.staticImports`;
   - the fs module cache metadata saves `staticImports` and reads it back (Vitest 4.1 stores no deps; the 5.1 patch read `cachedModule.deps`);
   - an fs cache hit returns it;
   - a later hit in the same process (`__vitestTmp`) returns the list kept on the rebuilt transformResult as `__vitestStaticImports`.

   The react-router worker's patch (wip/vitest-prefetch-react-router ca1f514) is equivalent; it keeps the list as `transformResult.deps` instead.

2. **`scripts/patch-vitest4-fetch-timing.mjs`** (every side, measurement only) is copied unchanged from the react-router run. Vitest 4.1 reports no `setupFetchDuration`/`collectFetchDuration`. The patch records, per file, the wall time with at least one worker `rpc().fetch` in flight, plus the call count. `scripts/phase.mjs` (also from that run) turns this into fetch wait = in-flight time during setup and collect; import = collect minus that; load = setup + collect. **These fetch-wait numbers aren't comparable with the Vitest 5.1 data** in `bench-data/vitest-pretransform`.

## The prefetch ran

This was checked with `scripts/count-prefetch.mjs`, a temporary counter in B's `module-runner.js`. The file was backed up and restored before the measured runs (sha256 393cc651… before and after). Results are in `verify/verify-prefetch.txt`:

| run                                            | worker processes | prefetches issued | used by an import |
| ---------------------------------------------- | ---------------- | ----------------- | ----------------- |
| fs cache off, B                                | 238              | 3112              | 3112              |
| fs cache on, first run (fills the cache), B    | 238              | 3142              | 3142              |
| fs cache on, cache hits, B                     | 238              | 3144              | 3144              |
| fs cache off, P1 Vite without the Vitest patch | 0                | 0                 | 0                 |

## Cache states

Vitest 4.1's fs module cache is `experimental.fsModuleCache`, off by default.

- `runs/nocache`: the project default (fs cache off), so the server transforms the whole graph every run. This is the "cold" state.
- `runs/warm`: `--experimental.fsModuleCache --experimental.fsModuleCachePath=<per-side dir>`, filled by w0.

## runs/nocache (fs module cache off, project default)

| side | vite                   | wall s mean (min-max) | load ms/file | import ms/file | fetch wait ms/file | tests ms/file | fetch RPCs/file |
| ---- | ---------------------- | --------------------- | ------------ | -------------- | ------------------ | ------------- | --------------- |
| A    | 7ef42b1                | 33.31 (31.34-34.60)   | 271.0        | 226.0          | 45.0               | 145.8         | 11.0            |
| A2   | 7ef42b1                | 33.41 (31.97-35.52)   | 271.1        | 226.1          | 44.9               | 146.8         | 11.0            |
| B    | 7dff772 + Vitest patch | 33.31 (31.52-34.34)   | 265.2        | 132.4          | 132.8              | 147.8         | 11.0            |

Paired per round (r1..r5):

| pair | wall s                            | mean  | load ms/file                   | mean | import ms/file                    | mean  | fetch wait ms/file                | mean  |
| ---- | --------------------------------- | ----- | ------------------------------ | ---- | --------------------------------- | ----- | --------------------------------- | ----- |
| A2-A | +1.70, -1.40, +0.81, -0.57, -0.02 | +0.10 | +16.3, -14.9, +4.9, -2.8, -3.3 | +0.1 | +12.7, -12.5, +5.0, -3.1, -1.2    | +0.2  | +3.6, -2.4, -0.1, +0.3, -2.0      | -0.1  |
| B-A  | +0.52, +0.66, +0.18, -0.38, -0.99 | -0.00 | -1.2, -1.0, -3.3, -8.3, -15.0  | -5.8 | -92.8, -92.1, -84.8, -99.1, -98.8 | -93.5 | +91.6, +91.1, +81.5, +90.8, +83.8 | +87.8 |

Load per file: B-A is negative in 5 of 5 rounds, but below the A2-A range only in 1 of 5. Wall: 0 of 5 outside the A2-A range.

## runs/warm (`--experimental.fsModuleCache`, per-side dir)

| side | vite                   | wall s mean (min-max) | load ms/file | import ms/file | fetch wait ms/file | tests ms/file | fetch RPCs/file |
| ---- | ---------------------- | --------------------- | ------------ | -------------- | ------------------ | ------------- | --------------- |
| A    | 7ef42b1                | 32.54 (30.82-33.70)   | 253.8        | 231.2          | 22.5               | 147.3         | 11.0            |
| A2   | 7ef42b1                | 32.69 (31.57-35.08)   | 255.0        | 232.6          | 22.3               | 148.4         | 11.0            |
| B    | 7dff772 + Vitest patch | 32.26 (31.37-32.81)   | 247.2        | 136.7          | 110.5              | 148.5         | 11.0            |

Paired per round (r1..r5):

| pair | wall s                            | mean  | load ms/file                   | mean | import ms/file                      | mean  | fetch wait ms/file                | mean  |
| ---- | --------------------------------- | ----- | ------------------------------ | ---- | ----------------------------------- | ----- | --------------------------------- | ----- |
| A2-A | +0.29, -1.30, +0.75, -0.36, +1.38 | +0.15 | +1.9, -14.4, +6.2, -5.1, +17.3 | +1.2 | +2.2, -13.6, +5.0, -4.4, +17.8      | +1.4  | -0.3, -0.8, +1.2, -0.7, -0.5      | -0.2  |
| B-A  | -0.78, -0.22, +1.18, -0.68, -0.89 | -0.28 | -13.4, -7.5, +7.0, -12.8, -6.3 | -6.6 | -102.4, -101.4, -78.7, -94.8, -95.6 | -94.6 | +89.1, +93.9, +85.7, +82.0, +89.3 | +88.0 |

Load per file: B-A is negative in 4 of 5 rounds and below the A2-A range in 0 of 5. Wall: 0 of 5 outside the A2-A range.

Environment setup is 0.1 ms/file on every side (node environment). Full per-round tables, including tests and env, are in `runs/*/summary.md`. Per-run logs and phase files (per-file numbers) are in `runs/*/`, and `runs/all.log` holds the run lines.

## Files

- `scripts/ph.sh`, `scripts/rounds.sh`, `scripts/link.sh`: one run, the rotated rounds, and the Vite swap. Paths are those of this session.
- `scripts/summ.mjs`: `node summ.mjs runs/<state>` writes `summary.md`.
- `scripts/phase.mjs`, `scripts/patch-vitest4-fetch-timing.mjs`: copied from the react-router run.
- `scripts/patch-vitest4-static-imports.mjs`: the passthrough (B only).
- `scripts/count-prefetch.mjs`: the verification counter (not used in measured runs).
