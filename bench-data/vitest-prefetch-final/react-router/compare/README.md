# react-router-website: why the earlier load gain shrank (A / A2 / B / C / D)

Same container, harness, project (react-router-website 8186f93, Vitest 4.1.4, 15 files / 86 tests) and patches as `../README.md`.
Measured 2026-12-09, 5 rounds (r1-r5) after a discarded warm-up, five sides rotated per round, cold and warm.
`scripts/ph.sh` now knows C and D; `scripts/pairs.mjs` prints paired per-round differences between any two sides.

- A = main 7ef42b1, A2 = second build of 7ef42b1 (A/A control).
- B = 435ab59 (limit of 64 and pre-transform skip).
- C = 7dff772 (no limit, no skip).
- D = 435ab59 with only the skip reverted (benchmark build, not committed anywhere). Revert diff (`verify/D-revert-skip.diff`):

```diff
--- a/packages/vite/src/node/server/environment.ts
+++ b/packages/vite/src/node/server/environment.ts
   get _preTransformRequests(): boolean {
-    return this.config.dev.preTransformRequests && !this._runnerPrefetches
+    return this.config.dev.preTransformRequests
   }
```

(`_runnerPrefetches` is still set by `fetchModule`, it is just no longer read. The two consumers of the getter in
`importAnalysis.ts` and `transformRequest.ts` therefore behave as on main.)

## Result

| state | side | wall s mean (min-max) | load ms/file | import ms/file | fetch wait ms/file |
| ----- | ---- | --------------------- | ------------ | -------------- | ------------------ |
| cold  | A    | 3.57 (3.44-3.72)      | 118.7        | 45.6           | 31.1               |
| cold  | A2   | 3.54 (3.33-3.83)      | 119.6        | 45.3           | 30.6               |
| cold  | B    | 3.69 (3.59-3.85)      | 113.8        | 27.5           | 44.0               |
| cold  | C    | 3.53 (3.33-3.76)      | 110.3        | 27.6           | 41.5               |
| cold  | D    | 3.58 (3.47-3.68)      | 115.5        | 28.2           | 45.8               |
| warm  | A    | 3.46 (3.11-3.74)      | 100.2        | 44.9           | 12.1               |
| warm  | A2   | 3.47 (3.27-3.87)      | 99.3         | 44.4           | 12.5               |
| warm  | B    | 3.36 (3.02-3.86)      | 94.7         | 26.8           | 26.2               |
| warm  | C    | 3.49 (3.29-3.64)      | 99.1         | 28.0           | 26.1               |
| warm  | D    | 3.30 (3.13-3.54)      | 90.0         | 26.2           | 24.8               |

Paired differences (mean of r1-r5; per-round values in `runs/{cold,warm}/pairs.txt`), against the A/A spread:

| pair                         | cold wall s    | warm wall s    | cold load ms/file | warm load ms/file |
| ---------------------------- | -------------- | -------------- | ----------------- | ----------------- |
| A/A spread (A2-A, per round) | -0.39 to +0.23 | -0.18 to +0.36 | -10.7 to +8.6     | -10.8 to +8.6     |
| B-A                          | +0.13          | -0.10          | -4.9              | -5.5              |
| C-A                          | -0.04          | +0.03          | -8.3              | -1.1              |
| D-A                          | +0.01          | -0.16          | -3.2              | -10.1             |
| C-B                          | -0.16          | +0.13          | -3.5              | +4.4              |
| D-B                          | -0.12          | -0.06          | +1.7              | -4.6              |

Every wall and load difference between B, C and D lies inside the A/A spread; none is established. Import per file falls by
~17-18 ms on B, C and D alike (every round beyond the A/A spread) and fetch wait rises by ~10-15 ms on all three (all rounds beyond the spread except C cold r5).

## What explains the lost gain?

Neither change. C-B and D-B are within noise, so neither the limit of 64 nor the skip costs anything here.

- The skip cannot act in Vitest: Vitest sets `preTransformRequests: false` for its environments (cli-api lines 10148, 10330, 14084
  in 4.1.4), so `_preTransformRequests` is already false on B, C and D, and D is functionally identical to B. D-B is a second
  control on top of A/A.
- The limit is never reached: max in-flight prefetches on B was 16 (cold run, and two warm runs), far below 64
  (`verify/B-max-inflight-log.txt`, temporary counter, restored by sha256).
- The earlier gap (7dff772: cold load -11.3 ms; 435ab59: -1.0 ms) is run-to-run noise. The A/A spread on load is about +-10 ms per
  round, and the same 435ab59 build measured B-A load -1.0 ms / +6.8 ms (cold / warm) in the earlier run and -4.9 / -5.5 here.
  C-A here is -8.3 cold, -1.1 warm.

## Checks

- Prefetch ran on B, C and D. Instrumented one cold and one warm run (B: two warm runs), then restored the builds. B: 106 cold, 108 and 109
  warm; C: 106 cold, 108 warm; D: 106 cold, 108 warm; always 43 distinct URLs. A and A2 have no `prefetchImports`.
- Results identical on all sides: 60 measured and warm-up runs, all exit 0, 15/15 files and 86/86 tests. 0 verify mismatches
  (Vite dir and sha, `prefetchImports` only on B/C/D, 6 patch lines only on B/C/D, timing patch on all). D's sha check reads
  435ab59 because it is a dirty worktree of that commit.
