# Vitest on remix-run/react-router-website: prefetch final commit (435ab59)

Rerun of `bench-data/vitest-prefetch/react-router` (7dff772) with B built from the final commit
`feat/module-runner-prefetch` 435ab59 (limit of 64 at once, pre-transform skip). Measured 2026-12-09, new cloud container,
4 vCPU, Vitest on Node v24.22.3, Vite builds on Node v22.23.5.

## Setup (unchanged from the earlier README except B)

- Project remix-run/react-router-website 8186f93, Vitest 4.1.4, happy-dom, pnpm 11.4.0 frozen install. Whole suite, 15 files, 86 tests.
- A = vitejs/vite 7ef42b1, A2 = second worktree/build of 7ef42b1 (A/A control; dist byte-identical), B = 435ab59 + the staticImports passthrough
  patch. Fetch-timing patch on all sides. Scripts are the earlier ones; only `ph.sh` changed (B expects 435ab59).
- 5 measured rounds (r1-r5) after a discarded warm-up, side order rotated, mean wall time. cold = default (fs cache off), warm = fsModuleCache on.
- Every run was verified before start (Vite dir and sha, `prefetchImports` present only on B, 6 patch lines only on B, timing patch on all):
  0 mismatches. 36 runs, all exit 0, 15/15 files and 86/86 tests on every side and round.
- Prefetch ran on B: a temporarily instrumented `queuePrefetch` (restored afterwards) logged 106 prefetches (cold), 108 and 109 (two warm runs),
  43 distinct URLs each time (`verify/`). A and A2 have no `prefetchImports`.

## Result

| state | side | wall s mean (min-max) | load ms/file | import ms/file | fetch wait ms/file |
| ----- | ---- | --------------------- | ------------ | -------------- | ------------------ |
| cold  | A    | 3.36 (3.18-3.62)      | 109.7        | 41.9           | 28.6               |
| cold  | A2   | 3.35 (3.16-3.78)      | 111.5        | 42.6           | 28.3               |
| cold  | B    | 3.42 (3.13-3.72)      | 108.8        | 27.0           | 41.4               |
| warm  | A    | 3.04 (2.91-3.27)      | 85.3         | 37.3           | 10.5               |
| warm  | A2   | 3.24 (3.00-3.62)      | 90.5         | 39.2           | 11.5               |
| warm  | B    | 3.41 (2.94-3.61)      | 92.1         | 26.5           | 25.5               |

Paired per-round B-A (r1-r5):

| state | wall s                            | mean  | A/A (A2-A) wall spread | rounds beyond A/A                          | load ms/file                   | mean |
| ----- | --------------------------------- | ----- | ---------------------- | ------------------------------------------ | ------------------------------ | ---- |
| cold  | -0.01, -0.25, +0.29, -0.21, +0.49 | +0.06 | -0.20 to +0.18         | 2 of 5 (+0.29, +0.49 slower; -0.25 faster) | -2.4, -8.3, -3.4, -4.7, +13.7  | -1.0 |
| warm  | -0.01, +0.34, +0.48, +0.34, +0.68 | +0.37 | +0.04 to +0.35         | 2 of 5 (+0.48, +0.68, slower)              | -2.1, -0.1, +10.6, +19.5, +5.9 | +6.8 |

Wall: cold +0.06 s (+1.8%), warm +0.37 s (+12%). Cold is inside the noise. Warm is slower in 4 of 5 rounds, but the A/A control also
drifted +0.20 s on average (A2 slower than A), so the warm gap is not cleanly established; it is not a speedup.
Import per file fell by 15 ms cold and 11 ms warm and fetch wait rose by 13 / 15 ms, as before. Net load per file: cold -1.0 ms (mixed sign), warm +6.8 ms (mixed sign).

## Compared with the earlier 7dff772 run (different container, so absolute times differ; ~4.1 s then, ~3.4 s now)

| state | metric (B-A)        | 7dff772   | 435ab59   |
| ----- | ------------------- | --------- | --------- |
| cold  | wall s              | -0.05     | +0.06     |
| cold  | load ms/file        | -11.3     | -1.0      |
| cold  | import / fetch wait | -18 / +11 | -15 / +13 |
| warm  | wall s              | -0.12     | +0.37     |
| warm  | load ms/file        | -3.4      | +6.8      |
| warm  | import / fetch wait | -19 / +16 | -11 / +15 |

The small gain in load seen on 7dff772 (cold) is gone; the suite is ~3 s dominated by happy-dom setup, so neither build shows a wall-time change.

Full tables: `runs/{cold,warm}/summary.md`; per-run records `runs/*/results.jsonl`, `*.phase.json`, `*.log`. `scripts/` as in the earlier run
(`paths.env.example` shows the layout the scripts expect under `/home/user/w-rr`).
