# Module runner prefetch under Vitest: vueuse unit project

Measured 2026-12-02 in one interleaved run: cloud container, 4 vCPU Intel Xeon @ 2.30GHz, 15 GB RAM, Node v22.23.5.

- Project: vueuse/vueuse 6680e578 with its own Vitest 5.1.0, `vitest run --project unit` (jsdom, 132 files),
  `--maxWorkers=4`, a separate `--fsModuleCachePath` per side. The earlier run (vueuse/ on
  wip/module-runner-prefetch-data) used a native-dom environment config from Dunqing/native-dom; that repository
  isn't available in this session, so this run uses vueuse's own unit config. Numbers aren't comparable with that run.
- Sides
  - A: Vite main 7ef42b1, stock Vitest.
  - A2: a second, separate worktree and build of 7ef42b1 (dist byte-identical to A), stock Vitest: A/A control.
  - B: feat/module-runner-prefetch 83f5102, stock Vitest.
  - C: 83f5102, Vitest patched with scripts/patch-vitest-static-imports.mjs (passes `staticImports` through
    Vitest's fs module cache).
- Each Vite build: `rolldown --config rolldown.config.ts` in packages/vite. Both resolved `vite@8.3.5` dirs in the
  suite's pnpm store are replaced by a symlink to the side's build. Before every run scripts/ph.sh checks the
  resolved Vite dir and commit, that `prefetchImports` is in its module-runner dist (B and C only; main already has an
  unrelated HMR `staticImports` map, so that string can't tell the builds apart) and that the Vitest dist carries the
  3 `staticImports` passthrough lines (C only; the patch is applied before C and reverted before other sides).
- One warm-up (w0) per side, then 6 rounds with the side order rotated each round (scripts/rounds.sh).
  runs/results.jsonl has every run (rounds.log is missing w0 A: its tee started before runs/ existed).
- Phases come from scripts/phase.mjs: fetch wait = setup + collect fetch durations, import = collect minus its fetch,
  load = setup + collect, env = environment load; all summed over files and divided by 132.

## Results (rounds r1-r6)

| side | vite                   | runs | wall s mean (min-max) | load ms/file | import ms/file | fetch wait ms/file | env ms/file | tests                         |
| ---- | ---------------------- | ---- | --------------------- | ------------ | -------------- | ------------------ | ----------- | ----------------------------- |
| A    | 7ef42b1                | 6    | 35.21 (33.65-36.98)   | 227          | 76.5           | 26.1               | 629         | 964 passed, 1 skipped, 1 todo |
| A2   | 7ef42b1                | 6    | 36.76 (35.15-37.49)   | 240          | 81.8           | 27.3               | 657         | same                          |
| B    | 83f5102                | 6    | 35.07 (34.01-36.18)   | 228          | 76.4           | 25.3               | 624         | same                          |
| C    | 83f5102 + Vitest patch | 6    | 35.24 (33.06-37.44)   | 213          | 25.4           | 58.9               | 641         | same                          |

All 28 runs passed (no failures, known or otherwise).

Paired per-round differences against A (r1..r6):

| pair | wall s                                | mean  | load ms/file                            | import ms/file                           | mean  | fetch wait ms/file                 | mean  |
| ---- | ------------------------------------- | ----- | --------------------------------------- | ---------------------------------------- | ----- | ---------------------------------- | ----- |
| A2-A | 3.30, 1.32, -0.07, 1.66, 1.93, 1.18   | +1.55 | 22.6, 14.9, -0.2, 16.2, 16.5, 5.8       | 7.2, 8.1, 1.1, 5.6, 6.2, 3.2             | +5.2  | 4.8, 0.8, 1.5, 2.0, -1.9, 0.0      | +1.2  |
| B-A  | 0.36, -0.92, -2.59, -0.41, 0.50, 2.21 | -0.14 | 7.5, 0.9, -26.1, 1.4, 3.0, 19.5         | 0.3, -2.4, -10.2, 0.5, 3.4, 7.3          | -0.2  | 1.9, 0.2, -2.9, -2.3, -2.3, 0.8    | -0.8  |
| C-A  | -0.59, -1.97, 0.46, -0.34, 1.21, 1.39 | +0.03 | -15.4, -20.9, -14.6, -19.2, -14.4, -4.5 | -50.2, -52.8, -54.7, -50.4, -51.8, -46.8 | -51.1 | 33.2, 31.9, 36.8, 29.2, 32.2, 33.7 | +32.8 |

## Reading

- B = A: no difference out of the box with stock Vitest, in wall time or any phase (all within the A/A spread).
- C: import time per file drops by 51 ms (-67%) in every round (range -47 to -55, A/A and B-A at most ±10), while fetch
  wait rises by 33 ms per file (range 29-37): the waiting moves from evaluation into the prefetch. Net load per file
  is -15 ms in 6 of 6 rounds, but the A/A control drifts by up to +23 ms, so that net gain is not established.
- Wall time: no real difference for B or C. The A/A control alone differs by +1.55 s mean (up to 3.3 s) with
  byte-identical dists, and jsdom environment setup (~630 ms per file) dominates this suite.
