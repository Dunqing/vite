## cold

rounds: r1 r2 r3 r4 r5; 10 test files per run

| side | runs | wall s mean (min-max) | load ms/file | import ms/file | fetch wait ms/file | env ms/file | tests ms/file | results (per project) |
|---|---|---|---|---|---|---|---|---|
| A | 5 | 5.54 (5.18-5.97) | 492.0 | 228.3 | 263.7 | 0.1 | 36.6 | svelte.dev: 3 failed | 34 passed (37); repl: 12 passed (12); site-kit: 51 passed (51) |
| A2 | 5 | 5.59 (5.18-6.15) | 502.9 | 224.7 | 278.1 | 0.1 | 37.2 | svelte.dev: 3 failed | 34 passed (37); repl: 12 passed (12); site-kit: 51 passed (51) |
| B | 5 | 5.53 (5.27-6.33) | 496.6 | 207.5 | 289.1 | 0.1 | 36.4 | svelte.dev: 3 failed | 34 passed (37); repl: 12 passed (12); site-kit: 51 passed (51) |

Paired per-round differences vs A (r1, r2, r3, r4, r5):

| pair | wall s per round | mean | load ms/file per round | mean | import ms/file per round | mean | fetch wait ms/file per round | mean |
|---|---|---|---|---|---|---|---|---|
| A2-A | +0.62, -0.36, -0.28, -0.54, +0.79 | +0.05 | +41.9, -43.7, -12.0, -22.5, +90.5 | +10.9 | +9.8, -12.3, -26.3, -20.3, +31.2 | -3.6 | +32.2, -31.5, +14.3, -2.2, +59.4 | +14.4 |
| B-A | -0.18, -0.28, -0.09, +0.36, +0.14 | -0.01 | -23.5, -29.6, -9.4, +43.2, +42.2 | +4.6 | -33.0, -26.7, -31.9, -18.5, +6.1 | -20.8 | +9.5, -2.8, +22.6, +61.8, +36.1 | +25.4 |

Load ms/file by project (mean over rounds):

| side | svelte.dev | repl | site-kit |
|---|---|---|---|
| A | 419.9 | 8.6 | 703.0 |
| A2 | 417.9 | 9.2 | 732.4 |
| B | 407.7 | 10.2 | 729.3 |

Test results identical across all 15 measured runs: yes

## warm

rounds: r1 r2 r3 r4 r5; 10 test files per run

| side | runs | wall s mean (min-max) | load ms/file | import ms/file | fetch wait ms/file | env ms/file | tests ms/file | results (per project) |
|---|---|---|---|---|---|---|---|---|
| A | 5 | 3.89 (3.79-4.11) | 242.4 | 203.6 | 38.7 | 0.1 | 35.5 | svelte.dev: 3 failed | 34 passed (37); repl: 12 passed (12); site-kit: 51 passed (51) |
| A2 | 5 | 4.09 (3.88-4.37) | 263.0 | 217.4 | 45.6 | 0.1 | 37.3 | svelte.dev: 3 failed | 34 passed (37); repl: 12 passed (12); site-kit: 51 passed (51) |
| B | 5 | 4.06 (3.66-4.55) | 249.6 | 189.1 | 60.4 | 0.1 | 36.8 | svelte.dev: 3 failed | 34 passed (37); repl: 12 passed (12); site-kit: 51 passed (51) |

Paired per-round differences vs A (r1, r2, r3, r4, r5):

| pair | wall s per round | mean | load ms/file per round | mean | import ms/file per round | mean | fetch wait ms/file per round | mean |
|---|---|---|---|---|---|---|---|---|
| A2-A | +0.57, +0.30, +0.09, -0.04, +0.08 | +0.20 | +20.5, +40.0, +5.9, +5.0, +31.9 | +20.6 | +21.9, +24.9, +0.8, +5.6, +15.9 | +13.8 | -1.3, +15.1, +5.1, -0.7, +16.0 | +6.9 |
| B-A | +0.29, -0.17, +0.25, +0.63, -0.14 | +0.17 | -18.8, +5.7, +25.9, +22.3, +0.7 | +7.2 | -17.0, -26.8, -3.4, +9.2, -34.5 | -14.5 | -1.8, +32.5, +29.3, +13.1, +35.2 | +21.7 |

Load ms/file by project (mean over rounds):

| side | svelte.dev | repl | site-kit |
|---|---|---|---|
| A | 196.2 | 8.7 | 358.5 |
| A2 | 216.5 | 8.9 | 384.7 |
| B | 198.5 | 9.8 | 373.3 |

Test results identical across all 15 measured runs: yes

