# Vitest: module runner prefetch on tanstack.com, rerun on the final prefetch commit

Rerun of `bench-data/vitest-prefetch/tanstack` (same project commit, Vitest version, patches, harness and method) with B built from **435ab59** (`feat/module-runner-prefetch`: limit of 64 prefetches at once + pre-transform skip) instead of 7dff772. Measured 2026-12-09, cloud container, 4 vCPU, Node v22.23.5. Only the fs-cache-off default state was run (no warm state).

## Result

Wall time is unchanged: B 36.18 s vs A 36.28 s (−0.10 s mean paired, −0.3%), inside the A/A noise. The prefetch ran (3100 prefetches issued, all used) and test results are identical on every side and every run. Load per file drops 9.4 ms (−3.1%), the same ~2–3% as the 7dff772 build (−5.8 ms); it is below the A2−A range in 4 of 5 rounds.

## Setup

- tanstack.com at 668a8e5, Vitest 4.1.11, project Vite 8.0.16 swapped per side by `scripts/link.sh`; `test:chat` = `vitest run --config vitest.chat.config.ts`, 238 files, forks pool, `maxWorkers: 4`, fs module cache off.
- A = A2 = 7ef42b1 (separate worktrees and builds, A/A control); B = 435ab59 + Vitest `staticImports` passthrough patch (`scripts/patch-vitest4-static-imports.mjs`). Every side also has the fetch-timing patch (measurement only). `scripts/ph.sh` checks the resolved Vite dir and commit, `prefetchImports` (3 matches on B, 0 on A/A2), 6 `staticImports` lines on B only, and the 2 fetch-timing markers before each run; no run failed a check.
- Round 0 (w0) is a discarded warm-up; r1–r5 are measured, sides rotated each round.
- Changes to the earlier scripts: only the expected SHA in `ph.sh` (7dff772 → 435ab59) and the B label in `summ.mjs`. The fetch-timing patch needs both args (`<vitest dir> <@vitest/runner dir>`).

## Results (`runs/nocache`)

| side | vite                   | wall s mean (min–max) | load ms/file | import ms/file | fetch wait ms/file | tests ms/file | fetch RPCs/file |
| ---- | ---------------------- | --------------------- | ------------ | -------------- | ------------------ | ------------- | --------------- |
| A    | 7ef42b1                | 36.28 (35.17–37.19)   | 301.5        | 246.7          | 54.8               | 152.2         | 11.0            |
| A2   | 7ef42b1                | 36.75 (36.28–37.41)   | 307.0        | 249.5          | 57.5               | 152.6         | 11.0            |
| B    | 435ab59 + Vitest patch | 36.18 (35.41–37.80)   | 292.1        | 143.4          | 148.7              | 155.1         | 11.0            |

Paired per round (r1..r5):

| pair | wall s                            | mean  | load ms/file                    | mean |
| ---- | --------------------------------- | ----- | ------------------------------- | ---- |
| A2−A | +1.12, +0.72, −0.01, +0.62, −0.05 | +0.48 | +9.7, +5.2, +1.8, +9.7, +1.4    | +5.6 |
| B−A  | +0.24, −0.47, +1.32, −0.14, −1.42 | −0.10 | −6.3, −16.0, +6.4, −11.0, −19.9 | −9.4 |

- Wall: B−A is outside the A2−A range [−0.05, +1.12] in 4 of 5 rounds (3 below, 1 above), so beyond A/A in no consistent direction: **within noise**. The one-sided mean is −0.10 s.
- Load per file: B−A is below the A2−A range [+1.4, +9.7] in 4 of 5 rounds, mean −9.4 ms (−3.1%).
- Import −103 ms/file and fetch wait +94 ms/file are the same in-flight shift as before (imports wait on fetches already in flight), so only load is a net figure. Fetch RPCs per file are identical (11.0): no extra server requests.
- Absolute times are ~3 s slower than the earlier session (A 36.3 s vs 33.3 s) because the machine differs; compare within a run, not across.

## Comparison with the earlier 7dff772 build (same state, fs cache off)

| build                 | wall B−A | load B−A ms/file | A/A wall | note                                |
| --------------------- | -------- | ---------------- | -------- | ----------------------------------- |
| 7dff772 (earlier run) | −0.00 s  | −5.8             | +0.10 s  | 0 of 5 rounds outside A/A on wall   |
| 435ab59 (this run)    | −0.10 s  | −9.4             | +0.48 s  | A/A spread is wider on this machine |

The limit of 64 and the pre-transform skip change nothing measurable on this suite: wall stays flat and load stays about 2–3% lower.

## Checks

- Test results: every run on every side (18 runs) is `1 failed | 236 passed | 1 skipped (238)` files, `3 failed | 2276 passed | 6 skipped` tests. The failing set is the same 3 tests in `harness-tests/core/builder-project-snapshot-read.test.ts` that time out on the project's own Vite 8.0.16 as well (see the earlier README's baseline).
- Prefetch ran: `verify/verify-prefetch.txt`, from a temporary counter in B's `module-runner.js` (`scripts/count-prefetch.mjs`, one run, not part of the measured rounds): 238 worker processes, 3100 prefetches issued, 3100 used by an import. The file was restored; sha256 prefix d3c3cb1a55e0 before and after (`verify/module-runner.sha-*`). The earlier 7dff772 run issued 3112 (the difference is the pre-transform skip and run-to-run variation).

## Files

`scripts/` (harness, as in the earlier run), `runs/nocache/` (per-run logs, phase files, `results.jsonl`, `summary.md`), `runs/rounds.out`, `verify/`.
