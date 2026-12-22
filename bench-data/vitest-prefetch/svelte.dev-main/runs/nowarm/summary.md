## cold

rounds: r1 r2 r3 r4 r5; 10 test files per run

| side | runs | wall s mean (min-max) | load ms/file | import ms/file | fetch wait ms/file | env ms/file | tests ms/file | results (per project) |
|---|---|---|---|---|---|---|---|---|
| A | 5 | 5.84 (5.37-6.07) | 552.0 | 248.0 | 304.0 | 0.1 | 37.4 | svelte.dev: 3 failed | 34 passed (37); repl: 12 passed (12); site-kit: 51 passed (51) |
| A2 | 5 | 5.97 (5.32-6.63) | 550.2 | 245.8 | 304.5 | 0.1 | 38.6 | svelte.dev: 3 failed | 34 passed (37); repl: 12 passed (12); site-kit: 51 passed (51) |
| B | 5 | 5.80 (5.17-6.15) | 508.5 | 75.9 | 432.6 | 0.1 | 38.2 | svelte.dev: 3 failed | 34 passed (37); repl: 12 passed (12); site-kit: 51 passed (51) |

Paired per-round differences vs A (r1, r2, r3, r4, r5):

| pair | wall s per round | mean | load ms/file per round | mean | import ms/file per round | mean | fetch wait ms/file per round | mean |
|---|---|---|---|---|---|---|---|---|
| A2-A | -0.05, +0.76, +0.24, -0.31, +0.04 | +0.14 | -9.2, +36.5, -11.1, -10.2, -15.0 | -1.8 | -13.7, +1.3, +1.4, -0.8, +0.5 | -2.3 | +4.6, +35.2, -12.4, -9.5, -15.5 | +0.5 |
| B-A | -0.20, -0.18, -0.06, +0.08, +0.18 | -0.04 | -33.8, -84.5, -41.3, -12.2, -46.1 | -43.6 | -151.5, -185.7, -174.0, -186.8, -162.7 | -172.1 | +117.7, +101.2, +132.7, +174.6, +116.6 | +128.6 |

Load ms/file by project (mean over rounds):

| side | svelte.dev | repl | site-kit |
|---|---|---|---|
| A | 445.6 | 9.1 | 820.7 |
| A2 | 458.9 | 10.5 | 799.3 |
| B | 425.2 | 10.1 | 737.1 |

Test results identical across all 15 measured runs: yes

## warm

rounds: r1 r2 r3 r4 r5; 10 test files per run

| side | runs | wall s mean (min-max) | load ms/file | import ms/file | fetch wait ms/file | env ms/file | tests ms/file | results (per project) |
|---|---|---|---|---|---|---|---|---|
| A | 5 | 4.34 (3.90-4.60) | 311.5 | 237.1 | 74.4 | 0.1 | 38.1 | svelte.dev: 3 failed | 34 passed (37); repl: 12 passed (12); site-kit: 51 passed (51) |
| A2 | 5 | 4.39 (3.96-4.71) | 295.3 | 230.4 | 64.9 | 0.1 | 38.2 | svelte.dev: 3 failed | 34 passed (37); repl: 12 passed (12); site-kit: 51 passed (51) |
| B | 5 | 4.19 (3.87-4.64) | 272.6 | 52.5 | 220.1 | 0.1 | 36.3 | svelte.dev: 3 failed | 34 passed (37); repl: 12 passed (12); site-kit: 51 passed (51) |

Paired per-round differences vs A (r1, r2, r3, r4, r5):

| pair | wall s per round | mean | load ms/file per round | mean | import ms/file per round | mean | fetch wait ms/file per round | mean |
|---|---|---|---|---|---|---|---|---|
| A2-A | +0.07, -0.06, -0.12, +0.22, +0.11 | +0.05 | -25.9, -49.4, +2.1, -5.3, -2.7 | -16.2 | -12.9, -19.3, -0.6, +6.6, -7.2 | -6.7 | -13.0, -30.1, +2.7, -11.9, +4.6 | -9.6 |
| B-A | +0.03, -0.67, -0.05, +0.45, -0.52 | -0.15 | -5.0, -100.1, -23.2, +11.6, -77.6 | -38.9 | -168.6, -209.6, -183.6, -165.0, -196.1 | -184.6 | +163.6, +109.5, +160.4, +176.6, +118.5 | +145.7 |

Load ms/file by project (mean over rounds):

| side | svelte.dev | repl | site-kit |
|---|---|---|---|
| A | 263.7 | 9.2 | 446.7 |
| A2 | 237.9 | 10.0 | 438.3 |
| B | 220.2 | 10.1 | 403.7 |

Test results identical across all 15 measured runs: yes

