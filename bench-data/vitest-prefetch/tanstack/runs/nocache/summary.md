## nocache

rounds: r1 r2 r3 r4 r5

| side | vite                   | runs | wall s mean (min-max) | load ms/file | import ms/file | fetch wait ms/file | env ms/file | tests ms/file | fetch RPCs/file | results (files / tests) |
| ---- | ---------------------- | ---- | --------------------- | ------------ | -------------- | ------------------ | ----------- | ------------- | --------------- | ----------------------- |
| A    | 7ef42b1                | 5    | 33.31 (31.34-34.60)   | 271.0        | 226.0          | 45.0               | 0.1         | 145.8         | 11.0            | 1 failed                | 236 passed | 1 skipped (238) / 3 failed | 2276 passed | 6 skipped (2285) |
| A2   | 7ef42b1                | 5    | 33.41 (31.97-35.52)   | 271.1        | 226.1          | 44.9               | 0.1         | 146.8         | 11.0            | 1 failed                | 236 passed | 1 skipped (238) / 3 failed | 2276 passed | 6 skipped (2285) |
| B    | 7dff772 + Vitest patch | 5    | 33.31 (31.52-34.34)   | 265.2        | 132.4          | 132.8              | 0.1         | 147.8         | 11.0            | 1 failed                | 236 passed | 1 skipped (238) / 3 failed | 2276 passed | 6 skipped (2285) |

Paired per-round differences vs A (r1, r2, r3, r4, r5):

| pair | wall s per round                  | mean  | load ms/file per round         | mean | import ms/file per round          | mean  | fetch wait ms/file per round      | mean  | env ms/file per round        | mean | tests ms/file per round      | mean | fetch RPCs/file per round    | mean |
| ---- | --------------------------------- | ----- | ------------------------------ | ---- | --------------------------------- | ----- | --------------------------------- | ----- | ---------------------------- | ---- | ---------------------------- | ---- | ---------------------------- | ---- |
| A2-A | +1.70, -1.40, +0.81, -0.57, -0.02 | +0.10 | +16.3, -14.9, +4.9, -2.8, -3.3 | +0.1 | +12.7, -12.5, +5.0, -3.1, -1.2    | +0.2  | +3.6, -2.4, -0.1, +0.3, -2.0      | -0.1  | -0.0, -0.0, -0.0, +0.0, +0.0 | -0.0 | +5.8, -4.0, +4.1, -3.0, +1.6 | +0.9 | +0.0, +0.0, +0.0, +0.0, +0.0 | +0.0 |
| B-A  | +0.52, +0.66, +0.18, -0.38, -0.99 | -0.00 | -1.2, -1.0, -3.3, -8.3, -15.0  | -5.8 | -92.8, -92.1, -84.8, -99.1, -98.8 | -93.5 | +91.6, +91.1, +81.5, +90.8, +83.8 | +87.8 | -0.0, +0.0, -0.0, +0.0, -0.0 | -0.0 | +4.1, +3.8, +3.7, -0.5, -1.6 | +1.9 | +0.0, +0.0, +0.0, +0.0, +0.0 | +0.0 |

B-A rounds outside the A2-A range: wall: 0 below / 0 above A2-A range [-1.40, +1.70]; load: 1 below / 0 above A2-A range [-14.92, +16.30]; import: 5 below / 0 above A2-A range [-12.48, +12.70]; fetch wait: 0 below / 5 above A2-A range [-2.44, +3.60]; env: 0 below / 2 above A2-A range [-0.03, +0.00]; tests: 0 below / 0 above A2-A range [-3.97, +5.79]; fetch RPCs/file,: 0 below / 0 above A2-A range [+0.00, +0.00]

Failing tests (all runs): identical in every run: FAIL harness-tests/core/builder-project-snapshot-read.test.ts > reads the original compressed canonical snapshot and validates its hash; FAIL harness-tests/core/builder-project-snapshot-read.test.ts > rejects corrupted source even if the stored JSON shape is valid; FAIL harness-tests/core/builder-project-snapshot-read.test.ts > stops decompression beyond the existing canonical byte limit;
