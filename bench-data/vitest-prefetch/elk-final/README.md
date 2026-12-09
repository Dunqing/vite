# Vitest: module runner prefetch on elk-zone/elk, final commit (435ab59)

Rerun of bench-data/vitest-prefetch/elk (see its README for the full method) with side B built from
435ab59 (`feat/module-runner-prefetch`: limit of 64 prefetches at once + pre-transform skip) instead of 7dff772.
Measured 2026-12-09 in a fresh cloud container (4 vCPU, Node v22.23.5, pnpm 12.23.0).

## Setup (unchanged from the earlier run, except B)

- elk dd8bd81, Nuxt 4.7.0, @nuxt/test-utils 4.4.0, Vitest 4.1.11; 7 test files, 53 tests, `vitest run`, default workers.
- A: 7ef42b1 (vite main). A2: a second worktree and build of 7ef42b1 (dist byte-identical to A, `cmp` checked).
  B: 435ab59 (main + the prefetch commits), `prefetchImports`: 3 matches in dist/node/module-runner.js.
- Both Vite dirs in elk's pnpm store (vite@8.4.0, vite@7.3.8) replaced by a symlink to the side's build;
  ph.sh verifies links, resolved Vite sha, prefetch code (B only), staticImports patch (B only), fetch-timing patch (all).
- Patches unchanged: patch-vitest41-static-imports.mjs (B only), patch-vitest41-fetch-timing.mjs (all sides).
- Cold = default, no fs cache; warm = `experimental.fsModuleCache`, own dir per side. Per state: warm-up round w0
  (discarded), 5 rounds, side order rotated per round. Only change in scripts: ph.sh expects 435ab59 for B.
- Prefetch check (temporary counter on the `[module runner] prefetching` line, removed before the measured runs;
  checks/pf-cold-B.txt): 2845 prefetches, 317 distinct URLs in one cold run (earlier 7dff772 run: 2848 / 317).
- Every measured run: exit 0, `7 passed (7)` / `53 passed (53)`, no retry lines. Results identical on all sides.

## Results (mean wall s, 5 rounds; B-A is paired per round; A/A = A2-A)

| state | A                | A2               | B (435ab59)      | B-A              | rounds B < A | beyond A/A range                                  | load ms/file B-A                              | env ms/file B-A              |
| ----- | ---------------- | ---------------- | ---------------- | ---------------- | ------------ | ------------------------------------------------- | --------------------------------------------- | ---------------------------- |
| cold  | 7.95 (7.82-8.12) | 7.71 (7.07-8.06) | 7.01 (6.81-7.26) | -0.94 s (-11.8%) | 5 of 5       | 4 of 5 (A/A -0.75..+0.04; the r5 -0.64 is inside) | +56.8 (5 of 5 positive, A/A -56..+59: inside) | +42.7 (5 of 5, A/A -22..+10) |
| warm  | 5.23 (4.88-5.37) | 5.20 (5.06-5.32) | 4.93 (4.84-5.05) | -0.31 s (-5.9%)  | 4 of 5       | 0 of 5 (A/A -0.29..+0.44)                         | -13.9 (5 of 5 negative, A/A -5..+23: inside)  | +2.1 (none)                  |

Per-round paired wall differences B-A: cold -1.13, -0.78, -1.18, -0.94, -0.64; warm -0.47, +0.05, -0.30, -0.52, -0.28.
Full tables (all phases, per round): runs/cold/summary.md, runs/warm/summary.md.

### Comparison with the earlier 7dff772 run (different container, so absolute times differ; this one is faster)

| state | 7dff772: B-A     | 435ab59: B-A     | 7dff772 load B-A | 435ab59 load B-A | 7dff772 env B-A | 435ab59 env B-A |
| ----- | ---------------- | ---------------- | ---------------- | ---------------- | --------------- | --------------- |
| cold  | -1.19 s (-11.7%) | -0.94 s (-11.8%) | +9.2             | +56.8            | +91.4           | +42.7           |
| warm  | -0.39 s (-5.8%)  | -0.31 s (-5.9%)  | -33.9            | -13.9            | +4.1            | +2.1            |

- The relative gain is the same: cold -11.8% (5 of 5), warm -5.9% (not established: 4 of 5 negative, inside A/A).
- The gain is in the tests phase (cold -441 ms/file, 5 of 5, A/A within +35..-238; warm -116, 5 of 5).
- Load per file: cold +57 ms/file is not established (mixed A/A range of ±60, and a bigger spread than before); warm -14.
- Environment setup on B is still slower in cold, in 5 of 5 rounds, but by 43 ms/file instead of 91 (A/A within
  -22..+10); not in warm (+2). Cause not investigated.
- Not measured: the effect of the limit of 64 alone (no 435ab59 minus the limit build).
