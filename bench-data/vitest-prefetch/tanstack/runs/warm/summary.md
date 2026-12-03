## warm

rounds: r1 r2 r3 r4 r5

| side | vite                   | runs | wall s mean (min-max) | load ms/file | import ms/file | fetch wait ms/file | env ms/file | tests ms/file | fetch RPCs/file | results (files / tests) |
| ---- | ---------------------- | ---- | --------------------- | ------------ | -------------- | ------------------ | ----------- | ------------- | --------------- | ----------------------- |
| A    | 7ef42b1                | 5    | 32.54 (30.82-33.70)   | 253.8        | 231.2          | 22.5               | 0.1         | 147.3         | 11.0            | 1 failed                | 236 passed | 1 skipped (238) / 3 failed | 2276 passed | 6 skipped (2285) |
| A2   | 7ef42b1                | 5    | 32.69 (31.57-35.08)   | 255.0        | 232.6          | 22.3               | 0.1         | 148.4         | 11.0            | 1 failed                | 236 passed | 1 skipped (238) / 3 failed | 2276 passed | 6 skipped (2285) |
| B    | 7dff772 + Vitest patch | 5    | 32.26 (31.37-32.81)   | 247.2        | 136.7          | 110.5              | 0.1         | 148.5         | 11.0            | 1 failed                | 236 passed | 1 skipped (238) / 3 failed | 2276 passed | 6 skipped (2285) |

Paired per-round differences vs A (r1, r2, r3, r4, r5):

| pair | wall s per round                  | mean  | load ms/file per round         | mean | import ms/file per round            | mean  | fetch wait ms/file per round      | mean  | env ms/file per round        | mean | tests ms/file per round      | mean | fetch RPCs/file per round    | mean |
| ---- | --------------------------------- | ----- | ------------------------------ | ---- | ----------------------------------- | ----- | --------------------------------- | ----- | ---------------------------- | ---- | ---------------------------- | ---- | ---------------------------- | ---- |
| A2-A | +0.29, -1.30, +0.75, -0.36, +1.38 | +0.15 | +1.9, -14.4, +6.2, -5.1, +17.3 | +1.2 | +2.2, -13.6, +5.0, -4.4, +17.8      | +1.4  | -0.3, -0.8, +1.2, -0.7, -0.5      | -0.2  | +0.0, +0.0, +0.0, -0.0, +0.0 | +0.0 | +1.3, -0.2, +1.8, +0.6, +2.3 | +1.2 | +0.0, +0.0, +0.0, +0.0, +0.0 | +0.0 |
| B-A  | -0.78, -0.22, +1.18, -0.68, -0.89 | -0.28 | -13.4, -7.5, +7.0, -12.8, -6.3 | -6.6 | -102.4, -101.4, -78.7, -94.8, -95.6 | -94.6 | +89.1, +93.9, +85.7, +82.0, +89.3 | +88.0 | +0.0, -0.0, -0.0, -0.0, +0.0 | +0.0 | +2.1, +2.0, +4.2, +3.0, -5.4 | +1.2 | +0.0, +0.0, +0.0, +0.0, +0.0 | +0.0 |

B-A rounds outside the A2-A range: wall: 0 below / 0 above A2-A range [-1.30, +1.38]; load: 0 below / 0 above A2-A range [-14.37, +17.28]; import: 5 below / 0 above A2-A range [-13.61, +17.78]; fetch wait: 0 below / 5 above A2-A range [-0.76, +1.24]; env: 2 below / 0 above A2-A range [-0.01, +0.04]; tests: 1 below / 2 above A2-A range [-0.20, +2.32]; fetch RPCs/file,: 0 below / 0 above A2-A range [+0.00, +0.00]

Failing tests (all runs): identical in every run: FAIL harness-tests/core/builder-project-snapshot-read.test.ts > reads the original compressed canonical snapshot and validates its hash; FAIL harness-tests/core/builder-project-snapshot-read.test.ts > rejects corrupted source even if the stored JSON shape is valid; FAIL harness-tests/core/builder-project-snapshot-read.test.ts > stops decompression beyond the existing canonical byte limit;
