| side | wall s mean (min–max) | load ms/file | svelte.dev | repl | site-kit | tests (svelte.dev; repl; site-kit) |
| ---- | --------------------- | ------------ | ---------- | ---- | -------- | ---------------------------------- |
| C    | 7.62 (6.82–8.27)      | 873          | 685        | 29   | 1320     | 3 failed                           | 34 passed (37); 12 passed (12); 51 passed (51) |
| C2   | 8.07 (7.60–8.56)      | 980          | 801        | 29   | 1441     | 3 failed                           | 34 passed (37); 12 passed (12); 51 passed (51) |
| R    | 6.84 (6.63–7.06)      | 538          | 441        | 22   | 789      | 6 failed                           | 31 passed (37); 12 passed (12); 51 passed (51) |

| pair | wall s per round                  | mean  | load ms/file per round       | mean |
| ---- | --------------------------------- | ----- | ---------------------------- | ---- |
| C2−C | -0.67, +0.35, +0.33, +1.75, +0.47 | +0.45 | +163, +34, +203, +149, -18   | +106 |
| R−C  | -1.57, -1.02, -0.72, -0.19, -0.41 | -0.78 | -326, -346, -328, -314, -361 | -335 |

Test results identical across rounds: C true, C2 true, R true
