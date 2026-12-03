## nocache

rounds: r1 r2 r3 r4 r5; 10 test files per run

| side | runs | wall s mean (min-max) | load ms/file | import ms/file | fetch wait ms/file | env ms/file | tests ms/file | results (per project) |
| ---- | ---- | --------------------- | ------------ | -------------- | ------------------ | ----------- | ------------- | --------------------- |
| A    | 5    | 12.02 (11.10-12.62)   | 1456.8       | 441.4          | 1015.4             | 0.5         | 60.2          | svelte.dev: 3 failed  | 34 passed (37); repl: 12 passed (12); site-kit: 51 passed (51) |
| A2   | 5    | 11.99 (10.85-13.20)   | 1416.8       | 443.4          | 973.4              | 0.5         | 59.4          | svelte.dev: 3 failed  | 34 passed (37); repl: 12 passed (12); site-kit: 51 passed (51) |
| B    | 5    | 10.12 (8.74-11.09)    | 901.4        | 107.9          | 793.5              | 0.6         | 67.7          | svelte.dev: 3 failed  | 34 passed (37); repl: 12 passed (12); site-kit: 51 passed (51) |

Paired per-round differences vs A (r1, r2, r3, r4, r5):

| pair | wall s per round                  | mean  | load ms/file per round                 | mean   | import ms/file per round               | mean   | fetch wait ms/file per round           | mean   |
| ---- | --------------------------------- | ----- | -------------------------------------- | ------ | -------------------------------------- | ------ | -------------------------------------- | ------ |
| A2-A | -0.51, -0.44, +0.74, +0.30, -0.25 | -0.03 | +7.8, -129.3, +14.4, +11.9, -104.9     | -40.0  | -4.6, -11.0, +24.6, +5.8, -4.6         | +2.0   | +12.4, -118.2, -10.2, +6.1, -100.4     | -42.1  |
| B-A  | -2.08, -2.20, -1.37, -1.52, -2.36 | -1.91 | -555.1, -579.5, -603.6, -552.2, -487.0 | -555.5 | -312.7, -303.7, -372.8, -358.4, -320.1 | -333.5 | -242.4, -275.8, -230.8, -193.8, -166.8 | -221.9 |

Load ms/file by project (mean over rounds):

| side | svelte.dev | repl | site-kit |
| ---- | ---------- | ---- | -------- |
| A    | 1223.7     | 43.5 | 2101.6   |
| A2   | 1245.4     | 45.6 | 1973.9   |
| B    | 804.9      | 36.3 | 1238.3   |

Test results identical across all 15 measured runs: yes

## warm

rounds: r1 r2 r3 r4 r5; 10 test files per run

| side | runs | wall s mean (min-max) | load ms/file | import ms/file | fetch wait ms/file | env ms/file | tests ms/file | results (per project) |
| ---- | ---- | --------------------- | ------------ | -------------- | ------------------ | ----------- | ------------- | --------------------- |
| A    | 5    | 8.51 (8.00-9.36)      | 715.2        | 401.0          | 314.2              | 0.5         | 53.2          | svelte.dev: 3 failed  | 34 passed (37); repl: 12 passed (12); site-kit: 51 passed (51) |
| A2   | 5    | 8.33 (7.53-8.69)      | 659.7        | 388.1          | 271.6              | 0.5         | 55.0          | svelte.dev: 3 failed  | 34 passed (37); repl: 12 passed (12); site-kit: 51 passed (51) |
| B    | 5    | 7.66 (6.93-8.56)      | 499.3        | 75.0           | 424.3              | 0.5         | 57.0          | svelte.dev: 3 failed  | 34 passed (37); repl: 12 passed (12); site-kit: 51 passed (51) |

Paired per-round differences vs A (r1, r2, r3, r4, r5):

| pair | wall s per round                  | mean  | load ms/file per round                 | mean   | import ms/file per round               | mean   | fetch wait ms/file per round         | mean   |
| ---- | --------------------------------- | ----- | -------------------------------------- | ------ | -------------------------------------- | ------ | ------------------------------------ | ------ |
| A2-A | +0.01, +0.01, -0.67, +0.38, -0.58 | -0.17 | -84.0, -20.0, -46.6, -44.4, -82.2      | -55.4  | -25.3, -8.0, -0.8, +3.6, -33.8         | -12.9  | -58.7, -12.0, -45.8, -48.0, -48.4    | -42.6  |
| B-A  | -0.92, -0.70, -2.42, -0.61, +0.45 | -0.84 | -280.8, -228.4, -307.7, -149.6, -112.9 | -215.9 | -360.4, -334.5, -342.3, -298.0, -294.7 | -326.0 | +79.6, +106.1, +34.6, +148.4, +181.8 | +110.1 |

Load ms/file by project (mean over rounds):

| side | svelte.dev | repl | site-kit |
| ---- | ---------- | ---- | -------- |
| A    | 651.0      | 22.8 | 968.4    |
| A2   | 577.8      | 20.9 | 921.9    |
| B    | 405.2      | 18.7 | 737.1    |

Test results identical across all 15 measured runs: yes
