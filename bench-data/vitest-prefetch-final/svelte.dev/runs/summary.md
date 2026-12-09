## nocache

rounds: r1 r2 r3 r4 r5; 10 test files per run

| side | runs | wall s mean (min-max) | load ms/file | import ms/file | fetch wait ms/file | env ms/file | tests ms/file | results (per project) |
| ---- | ---- | --------------------- | ------------ | -------------- | ------------------ | ----------- | ------------- | --------------------- |
| A    | 5    | 8.82 (8.36-9.34)      | 1001.7       | 317.2          | 684.5              | 0.4         | 42.7          | svelte.dev: 3 failed  | 34 passed (37); repl: 12 passed (12); site-kit: 51 passed (51) |
| A2   | 5    | 8.92 (8.76-9.15)      | 1032.6       | 319.1          | 713.5              | 0.4         | 43.0          | svelte.dev: 3 failed  | 34 passed (37); repl: 12 passed (12); site-kit: 51 passed (51) |
| B    | 5    | 7.40 (7.07-7.66)      | 664.0        | 71.1           | 592.9              | 0.4         | 45.9          | svelte.dev: 3 failed  | 34 passed (37); repl: 12 passed (12); site-kit: 51 passed (51) |

Paired per-round differences vs A (r1, r2, r3, r4, r5):

| pair | wall s per round                  | mean  | load ms/file per round                 | mean   | import ms/file per round               | mean   | fetch wait ms/file per round       | mean  |
| ---- | --------------------------------- | ----- | -------------------------------------- | ------ | -------------------------------------- | ------ | ---------------------------------- | ----- |
| A2-A | +0.05, -0.33, +0.50, +0.29, -0.02 | +0.10 | +18.6, -34.0, +57.4, +110.3, +2.1      | +30.9  | -13.5, -2.6, +21.0, +18.4, -13.9       | +1.9   | +32.1, -31.4, +36.4, +91.9, +16.0  | +29.0 |
| B-A  | -1.11, -1.82, -1.07, -0.99, -2.10 | -1.42 | -270.4, -420.1, -256.0, -302.6, -439.6 | -337.7 | -271.4, -239.6, -215.1, -234.1, -270.4 | -246.1 | +1.0, -180.5, -40.9, -68.5, -169.2 | -91.6 |

Load ms/file by project (mean over rounds):

| side | svelte.dev | repl | site-kit |
| ---- | ---------- | ---- | -------- |
| A    | 825.7      | 31.3 | 1464.3   |
| A2   | 889.6      | 33.5 | 1461.0   |
| B    | 560.4      | 27.6 | 952.5    |

Test results identical across all 15 measured runs: yes

## warm

rounds: r1 r2 r3 r4 r5; 10 test files per run

| side | runs | wall s mean (min-max) | load ms/file | import ms/file | fetch wait ms/file | env ms/file | tests ms/file | results (per project) |
| ---- | ---- | --------------------- | ------------ | -------------- | ------------------ | ----------- | ------------- | --------------------- |
| A    | 5    | 7.04 (6.68-7.69)      | 560.4        | 310.1          | 250.3              | 0.4         | 44.1          | svelte.dev: 3 failed  | 34 passed (37); repl: 12 passed (12); site-kit: 51 passed (51) |
| A2   | 5    | 6.91 (6.68-7.37)      | 573.1        | 310.9          | 262.1              | 0.4         | 44.6          | svelte.dev: 3 failed  | 34 passed (37); repl: 12 passed (12); site-kit: 51 passed (51) |
| B    | 5    | 6.34 (6.10-6.45)      | 412.8        | 72.0           | 340.8              | 0.4         | 48.8          | svelte.dev: 3 failed  | 34 passed (37); repl: 12 passed (12); site-kit: 51 passed (51) |

Paired per-round differences vs A (r1, r2, r3, r4, r5):

| pair | wall s per round                  | mean  | load ms/file per round                 | mean   | import ms/file per round               | mean   | fetch wait ms/file per round        | mean  |
| ---- | --------------------------------- | ----- | -------------------------------------- | ------ | -------------------------------------- | ------ | ----------------------------------- | ----- |
| A2-A | +0.56, -0.09, -0.87, +0.20, -0.44 | -0.13 | +79.1, +55.0, -43.3, -1.8, -26.1       | +12.6  | +21.4, +15.1, -26.4, +10.5, -16.5      | +0.8   | +57.7, +39.9, -16.8, -12.2, -9.6    | +11.8 |
| B-A  | -0.49, -0.46, -1.23, -0.28, -1.02 | -0.70 | -132.0, -114.1, -212.1, -110.5, -169.6 | -147.6 | -242.8, -245.2, -273.3, -182.3, -246.7 | -238.1 | +110.8, +131.1, +61.3, +71.9, +77.1 | +90.4 |

Load ms/file by project (mean over rounds):

| side | svelte.dev | repl | site-kit |
| ---- | ---------- | ---- | -------- |
| A    | 501.5      | 24.5 | 768.1    |
| A2   | 509.0      | 19.4 | 791.5    |
| B    | 319.4      | 17.1 | 628.5    |

Test results identical across all 15 measured runs: yes
