# Vitest main: module runner prefetch on elk-zone/elk

Measured 2026-12-22 in one session: cloud container, 4 vCPU, 15 GB RAM, Node v22.24.0. Benchmark only.
Method as in ../elk/README.md and ../elk-final/README.md, except as below.

## Setup

- Vitest: built from vitest-dev/vitest main 5570eb09c11554dc687b7687723964751cfc8842 (5.2.0-beta.3), packed with
  `pnpm pack` and installed into elk with `file:` overrides (scripts/elk-vitest-overrides.patch).
- One patch on every side, so only Vite differs: scripts/vitest-5570eb09-static-imports.patch passes Vite's
  `staticImports` through `getCachedResult`, the fs module cache metadata and both cache-hit paths, and the
  `fetchWarmModules` entries. With a Vite that does not send the field (A, A2) it stays `undefined`.
- No timing patch: Vitest main reports `setupFetchDuration` / `collectFetchDuration` itself.
- Vite: A = 7ef42b1 (vite main), A2 = a second worktree and build of 7ef42b1 (dist identical to A), B = 435ab59
  (`feat/module-runner-prefetch`). Both Vite dirs in elk's pnpm store (8.4.0 and 7.3.8) are symlinked to the side's
  build; ph.sh checks links, resolved Vite sha, prefetch code (B only) and the patch before every run.
- Project: elk-zone/elk dd8bd81, Nuxt 4.7.0, @nuxt/test-utils 4.4.0, 7 test files, 53 tests, `vitest run` with the
  project config and no extra CLI options except the reporter.
- Cache states, both with Vitest defaults (`fsModuleCache` on): per side, `node_modules/.vitest-cache` and
  `node_modules/.vite` point to the side's own directory. cold = both removed before the run; warm = the run right
  after that side's cold run (`Cache 286 from disk, 1 transformed`). Warm-up round w0 discarded, then r1-r5 with the
  side order rotated. elk has no dependency-optimizer output here.

## Results (5 rounds; B-A paired per round; A/A = A2-A)

| state | A wall s          | A2 wall s         | B wall s         | B-A              | rounds B < A | rounds below the A/A range | A/A range    | load ms/file A / A2 / B | load B-A       |
| ----- | ----------------- | ----------------- | ---------------- | ---------------- | ------------ | -------------------------- | ------------ | ----------------------- | -------------- |
| cold  | 9.88 (9.39-10.30) | 9.83 (9.07-10.45) | 8.58 (8.10-9.06) | -1.30 s (-13.1%) | 5 of 5       | 5 of 5                     | -0.31..+0.22 | 678 / 668 / 713         | +34, not clear |
| warm  | 6.65 (6.51-6.86)  | 6.67 (6.19-7.04)  | 6.19 (5.85-6.60) | -0.46 s (-6.9%)  | 5 of 5       | 3 of 5                     | -0.42..+0.35 | 317 / 305 / 280         | -37            |

Per file, B-A (all phases and rounds in runs/{cold,warm}/summary.md):

| state | import         | fetch wait    | tests         | environment setup          | load                                     |
| ----- | -------------- | ------------- | ------------- | -------------------------- | ---------------------------------------- |
| cold  | -55.0 (5 of 5) | +123 (0 of 5) | -516 (5 of 5) | -3.5 (none)                | +34 (2 of 5 lower; inside A/A in 3 of 5) |
| warm  | -49.7 (5 of 5) | +28 (0 of 5)  | -135 (5 of 5) | -19 (4 of 5, A/A -16..+24) | -37 (4 of 5 lower; A/A -33..+7)          |

"(n of 5)" is the number of rounds where B is lower than A.

Results: all 30 measured runs exit 0, `7 passed (7)` / `53 passed (53)`, no retries, same list of passing files.

## Did prefetch, fetchWarmModules and prewarm run?

Separate check runs with temporary counters (scripts/check-counters.mjs, reverted before the measured rounds;
checks/*.log, one line per event):

| check run | prefetches (distinct URLs) | fetchWarmModules calls | snapshot sizes   | answered from snapshot | fetch RPCs | prewarm calls |
| --------- | -------------------------- | ---------------------- | ---------------- | ---------------------- | ---------- | ------------- |
| cold A    | 0                          | 7                      | 4, 4, 4, 549-557 | 1219                   | 974        | 0             |
| cold B    | 2914 (322)                 | 7                      | 4, 4, 4, 549-559 | 1220                   | 973        | 0             |
| warm A    | 0                          | 7                      | 4, 6, 8, 556     | 1235                   | 958        | 0             |
| warm B    | 2929 (322)                 | 7                      | 4, 34, 34, 556   | 1272                   | 921        | 0             |

- `fetchWarmModules` runs on every side, in cold runs too. The first 4 workers start together and get almost empty
  snapshots; the last 3 get about 550 entries.
- Vitest's prewarm never ran: `poolRunner.prewarm` only handles the `node`, `edge-runtime`, `jsdom` and `happy-dom`
  environments, and elk uses the `nuxt` environment. This run says nothing about prefetch next to prewarm.
- There is no run with `fetchWarmModules` disabled, so its own effect on the B-A gap is not isolated.

## Compared with Vitest 4.1.11 (../elk-final, same project and Vite commits)

Different container and session: compare the B-A differences, not the absolute times. 4.1 "cold" had the fs cache off
and "warm" turned it on by option; here both have it on by default.

| state | 4.1 wall B-A     | main wall B-A    | 4.1 / main load B-A | 4.1 / main env B-A | 4.1 / main tests B-A |
| ----- | ---------------- | ---------------- | ------------------- | ------------------ | -------------------- |
| cold  | -0.94 s (-11.8%) | -1.30 s (-13.1%) | +57 / +34           | +43 / -4           | -441 / -516          |
| warm  | -0.31 s (-5.9%)  | -0.46 s (-6.9%)  | -14 / -37           | +2 / -19           | -116 / -135          |

The cold environment setup slowdown seen on 4.1 (+43 and +91 ms/file) does not appear here. Cause not investigated.

## Files

- runs/{cold,warm}/: per run log, phase JSON, results.jsonl, rounds.log, summary.md.
- checks/: counter logs. logs/: builds, installs, the first stock run, the measured rounds.
- scripts/: ph.sh (one run), rounds.sh, phase.mjs, summ.mjs, beyond.mjs (A/A comparison), check-counters.mjs,
  elk-link-paths (move those two Vite dirs aside and symlink them first), the Vitest patch and elk overrides.
