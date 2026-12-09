## nocache

rounds: r1 r2 r3 r4 r5

| side | vite                   | runs | wall s mean (min-max) | load ms/file | import ms/file | fetch wait ms/file | env ms/file | tests ms/file | fetch RPCs/file | results (files / tests) |
| ---- | ---------------------- | ---- | --------------------- | ------------ | -------------- | ------------------ | ----------- | ------------- | --------------- | ----------------------- |
| A    | 7ef42b1                | 5    | 36.28 (35.17-37.19)   | 301.5        | 246.7          | 54.8               | 0.1         | 152.2         | 11.0            | 1 failed                | 236 passed | 1 skipped (238) / 3 failed | 2276 passed | 6 skipped (2285) |
| A2   | 7ef42b1                | 5    | 36.75 (36.28-37.41)   | 307.0        | 249.5          | 57.5               | 0.1         | 152.6         | 11.0            | 1 failed                | 236 passed | 1 skipped (238) / 3 failed | 2276 passed | 6 skipped (2285) |
| B    | 435ab59 + Vitest patch | 5    | 36.18 (35.41-37.80)   | 292.1        | 143.4          | 148.7              | 0.1         | 155.1         | 11.0            | 1 failed                | 236 passed | 1 skipped (238) / 3 failed | 2276 passed | 6 skipped (2285) |

Paired per-round differences vs A (r1, r2, r3, r4, r5):

| pair | wall s per round                  | mean  | load ms/file per round          | mean | import ms/file per round             | mean   | fetch wait ms/file per round       | mean  | env ms/file per round        | mean | tests ms/file per round      | mean | fetch RPCs/file per round    | mean |
| ---- | --------------------------------- | ----- | ------------------------------- | ---- | ------------------------------------ | ------ | ---------------------------------- | ----- | ---------------------------- | ---- | ---------------------------- | ---- | ---------------------------- | ---- |
| A2-A | +1.12, +0.72, -0.01, +0.62, -0.05 | +0.48 | +9.7, +5.2, +1.8, +9.7, +1.4    | +5.6 | +6.9, +2.2, +1.1, +5.4, -1.3         | +2.9   | +2.8, +3.0, +0.7, +4.3, +2.7       | +2.7  | -0.0, +0.0, +0.0, -0.0, -0.0 | -0.0 | +5.0, +1.2, -4.9, +0.8, -0.1 | +0.4 | +0.0, +0.0, +0.0, +0.0, +0.0 | +0.0 |
| B-A  | +0.24, -0.47, +1.32, -0.14, -1.42 | -0.10 | -6.3, -16.0, +6.4, -11.0, -19.9 | -9.4 | -95.4, -107.7, -94.8, -105.1, -113.3 | -103.3 | +89.0, +91.7, +101.2, +94.1, +93.4 | +93.9 | -0.0, -0.0, -0.0, -0.0, -0.0 | -0.0 | +5.7, +4.0, +3.9, +3.9, -2.8 | +2.9 | +0.0, +0.0, +0.0, +0.0, +0.0 | +0.0 |

B-A rounds outside the A2-A range: wall: 3 below / 1 above A2-A range [-0.05, +1.12]; load: 4 below / 0 above A2-A range [+1.39, +9.70]; import: 5 below / 0 above A2-A range [-1.33, +6.93]; fetch wait: 0 below / 5 above A2-A range [+0.73, +4.26]; env: 2 below / 0 above A2-A range [-0.01, +0.02]; tests: 0 below / 1 above A2-A range [-4.86, +4.99]; fetch RPCs/file,: 0 below / 0 above A2-A range [+0.00, +0.00]

Failing tests (all runs): identical in every run: FAIL harness-tests/core/builder-project-snapshot-read.test.ts > reads the original compressed canonical snapshot and validates its hash; FAIL harness-tests/core/builder-project-snapshot-read.test.ts > rejects corrupted source even if the stored JSON shape is valid; FAIL harness-tests/core/builder-project-snapshot-read.test.ts > stops decompression beyond the existing canonical byte limit;
