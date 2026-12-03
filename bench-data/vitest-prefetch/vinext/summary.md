## unit-cold

rounds: r1 r2 r3 r4 r5

| side | vite    | Vitest staticImports patch lines | runs | exit | wall s mean (min-max) | load ms/file | import ms/file | fetch wait ms/file | setup files ms/file | env ms/file | tests ms/file | rpc fetches | results                        |
| ---- | ------- | -------------------------------- | ---- | ---- | --------------------- | ------------ | -------------- | ------------------ | ------------------- | ----------- | ------------- | ----------- | ------------------------------ |
| A    | 7ef42b1 | 0                                | 5    | 0    | 28.04 (26.34-29.86)   | 149.4        | 102.6          | 46.8               | 0.0                 | 0.1         | 23            | 4961        | 267 passed (267) / 2659 passed | 34 skipped (2693) |
| A2   | 7ef42b1 | 0                                | 5    | 0    | 27.72 (25.54-29.02)   | 148.3        | 102.8          | 45.4               | 0.0                 | 0.1         | 22            | 4961        | 267 passed (267) / 2659 passed | 34 skipped (2693) |
| B    | 7dff772 | 0                                | 5    | 0    | 26.12 (24.36-27.20)   | 130.5        | 39.5           | 91.0               | 0.0                 | 0.1         | 22            | 4961        | 267 passed (267) / 2659 passed | 34 skipped (2693) |

Paired per-round differences vs A (r1, r2, r3, r4, r5):

| pair | wall s per round                  | mean  | load ms/file per round            | mean  | import ms/file per round          | mean  | fetch wait ms/file per round      | mean  | tests ms/file per round      | mean |
| ---- | --------------------------------- | ----- | --------------------------------- | ----- | --------------------------------- | ----- | --------------------------------- | ----- | ---------------------------- | ---- |
| A2-A | -0.84, -0.48, +1.11, -0.80, -0.57 | -0.31 | -2.9, -3.9, +8.3, -3.6, -3.6      | -1.1  | -0.7, -2.2, +6.7, -2.5, +0.0      | +0.3  | -2.3, -1.7, +1.6, -1.0, -3.6      | -1.4  | -1.4, -1.3, -0.2, +0.7, -3.4 | -1.1 |
| B-A  | -2.66, -0.80, -1.92, -1.98, -2.26 | -1.92 | -23.7, -13.3, -15.6, -18.5, -23.4 | -18.9 | -67.7, -63.6, -59.3, -58.6, -66.1 | -63.1 | +44.0, +50.4, +43.7, +40.0, +42.7 | +44.2 | -2.5, -0.2, -2.0, +0.9, -1.5 | -1.1 |

## unit-warm

rounds: r1 r2 r3 r4 r5

| side | vite    | Vitest staticImports patch lines | runs | exit | wall s mean (min-max) | load ms/file | import ms/file | fetch wait ms/file | setup files ms/file | env ms/file | tests ms/file | rpc fetches | results                        |
| ---- | ------- | -------------------------------- | ---- | ---- | --------------------- | ------------ | -------------- | ------------------ | ------------------- | ----------- | ------------- | ----------- | ------------------------------ |
| A    | 7ef42b1 | 0                                | 5    | 0    | 24.28 (23.69-25.18)   | 119.8        | 97.2           | 22.6               | 0.0                 | 0.1         | 20            | 4961        | 267 passed (267) / 2659 passed | 34 skipped (2693) |
| A2   | 7ef42b1 | 0                                | 5    | 0    | 24.14 (23.45-25.21)   | 119.2        | 96.2           | 23.0               | 0.0                 | 0.1         | 20            | 4961        | 267 passed (267) / 2659 passed | 34 skipped (2693) |
| B    | 7dff772 | 6                                | 5    | 0    | 23.80 (23.35-24.08)   | 109.7        | 38.7           | 71.0               | 0.0                 | 0.1         | 21            | 4961        | 267 passed (267) / 2659 passed | 34 skipped (2693) |

Paired per-round differences vs A (r1, r2, r3, r4, r5):

| pair | wall s per round                  | mean  | load ms/file per round         | mean  | import ms/file per round          | mean  | fetch wait ms/file per round      | mean  | tests ms/file per round      | mean |
| ---- | --------------------------------- | ----- | ------------------------------ | ----- | --------------------------------- | ----- | --------------------------------- | ----- | ---------------------------- | ---- |
| A2-A | +0.34, -0.47, -0.39, -0.20, +0.02 | -0.14 | +3.0, -2.2, -3.3, -1.0, +0.4   | -0.6  | +2.6, -3.0, -2.9, -2.2, +0.6      | -1.0  | +0.4, +0.8, -0.5, +1.2, -0.3      | +0.3  | -0.1, -0.4, -0.1, -0.1, -0.6 | -0.3 |
| B-A  | -0.23, -0.58, +0.18, -0.68, -1.10 | -0.48 | -9.3, -8.7, -9.3, -11.3, -11.7 | -10.1 | -55.7, -58.4, -56.5, -60.6, -60.9 | -58.4 | +46.4, +49.7, +47.2, +49.3, +49.2 | +48.4 | +0.8, +0.8, +1.7, +0.7, -0.2 | +0.8 |

## integration-cold

rounds: r1 r2 r3 r4 r5

| side | vite    | Vitest staticImports patch lines | runs | exit | wall s mean (min-max) | load ms/file | import ms/file | fetch wait ms/file | setup files ms/file | env ms/file | tests ms/file | rpc fetches | results                     |
| ---- | ------- | -------------------------------- | ---- | ---- | --------------------- | ------------ | -------------- | ------------------ | ------------------- | ----------- | ------------- | ----------- | --------------------------- |
| A    | 7ef42b1 | 0                                | 5    | 0    | 91.00 (89.32-93.55)   | 2709.5       | 526.3          | 2086.9             | 96.3                | 0.1         | 1084          | 28077       | 57 passed (57) / 577 passed | 12 skipped (589) |
| A2   | 7ef42b1 | 0                                | 5    | 0    | 88.90 (87.20-90.86)   | 2651.5       | 519.1          | 2037.2             | 95.2                | 0.1         | 1048          | 28077       | 57 passed (57) / 577 passed | 12 skipped (589) |
| B    | 7dff772 | 0                                | 5    | 0    | 75.28 (73.25-77.99)   | 1972.5       | 168.4          | 1702.6             | 101.5               | 0.1         | 823           | 28077       | 57 passed (57) / 577 passed | 12 skipped (589) |

Paired per-round differences vs A (r1, r2, r3, r4, r5):

| pair | wall s per round                       | mean   | load ms/file per round                 | mean   | import ms/file per round               | mean   | fetch wait ms/file per round           | mean   | tests ms/file per round                | mean   |
| ---- | -------------------------------------- | ------ | -------------------------------------- | ------ | -------------------------------------- | ------ | -------------------------------------- | ------ | -------------------------------------- | ------ |
| A2-A | -2.68, -1.95, -2.20, -1.00, -2.66      | -2.10  | -62.8, -78.1, -130.4, -2.6, -16.1      | -58.0  | -6.6, -13.7, -12.1, -6.9, +3.2         | -7.2   | -54.6, -60.7, -116.4, +2.1, -19.2      | -49.8  | -40.0, -20.8, -6.6, -18.2, -93.9       | -35.9  |
| B-A  | -18.26, -18.18, -14.21, -16.07, -11.87 | -15.72 | -819.8, -843.5, -709.9, -713.7, -598.3 | -737.0 | -368.4, -370.2, -353.3, -358.6, -339.4 | -358.0 | -456.1, -473.9, -359.9, -364.5, -267.0 | -384.3 | -286.5, -270.9, -229.1, -289.8, -229.4 | -261.1 |

## integration-warm

rounds: r1 r2 r3 r4 r5

| side | vite    | Vitest staticImports patch lines | runs | exit | wall s mean (min-max) | load ms/file | import ms/file | fetch wait ms/file | setup files ms/file | env ms/file | tests ms/file | rpc fetches | results                     |
| ---- | ------- | -------------------------------- | ---- | ---- | --------------------- | ------------ | -------------- | ------------------ | ------------------- | ----------- | ------------- | ----------- | --------------------------- |
| A    | 7ef42b1 | 0                                | 5    | 0    | 86.64 (70.01-91.61)   | 2611.2       | 540.7          | 1971.6             | 98.9                | 0.1         | 927           | 28077       | 57 passed (57) / 577 passed | 12 skipped (589) |
| A2   | 7ef42b1 | 0                                | 5    | 0    | 81.27 (68.07-90.32)   | 2407.2       | 526.1          | 1784.6             | 96.5                | 0.1         | 886           | 28077       | 57 passed (57) / 577 passed | 12 skipped (589) |
| B    | 7dff772 | 6                                | 5    | 0    | 74.77 (72.52-77.12)   | 1996.5       | 168.5          | 1726.6             | 101.4               | 0.1         | 753           | 28077       | 57 passed (57) / 577 passed | 12 skipped (589) |

Paired per-round differences vs A (r1, r2, r3, r4, r5):

| pair | wall s per round                      | mean   | load ms/file per round                | mean   | import ms/file per round               | mean   | fetch wait ms/file per round           | mean   | tests ms/file per round               | mean   |
| ---- | ------------------------------------- | ------ | ------------------------------------- | ------ | -------------------------------------- | ------ | -------------------------------------- | ------ | ------------------------------------- | ------ |
| A2-A | -1.68, -0.13, -2.23, -0.58, -22.26    | -5.38  | -52.4, -35.1, -101.9, -8.5, -822.1    | -204.0 | -25.1, +3.0, -19.9, -5.3, -25.7        | -14.6  | -27.9, -37.6, -71.4, -2.2, -795.6      | -186.9 | -10.1, -19.2, +33.6, -2.4, -209.8     | -41.6  |
| B-A  | -17.83, +5.15, -17.40, -16.05, -13.21 | -11.87 | -828.5, +70.5, -809.2, -835.5, -670.9 | -614.7 | -376.4, -353.6, -379.0, -381.7, -370.2 | -372.2 | -454.3, +417.8, -424.9, -459.2, -304.6 | -245.0 | -212.1, -62.0, -198.2, -167.1, -232.4 | -174.4 |

## wall-time medians (s), measured rounds

unit-cold A median 27.996 runs: [29.86,27.996,26.805,26.343,29.195]
unit-cold A2 median 27.918 runs: [29.023,27.515,27.918,25.54,28.629]
unit-cold B median 26.933 runs: [27.202,27.197,24.885,24.365,26.933]
unit-warm A median 23.932 runs: [23.692,23.932,23.839,24.751,25.185]
unit-warm A2 median 24.034 runs: [24.034,23.461,23.45,24.547,25.206]
unit-warm B median 24.022 runs: [23.459,23.347,24.022,24.071,24.084]
integration-cold A median 89.874 runs: [93.545,92.407,89.874,89.317,89.86]
integration-cold A2 median 88.315 runs: [90.864,90.452,87.677,88.315,87.204]
integration-cold B median 75.284 runs: [75.284,74.228,75.664,73.245,77.991]
integration-warm A median 90.354 runs: [90.354,70.009,91.61,90.906,90.334]
integration-warm A2 median 88.674 runs: [88.674,69.878,89.379,90.324,68.071]
integration-warm B median 74.852 runs: [72.522,75.157,74.207,74.852,77.122]

## verification runs (counting build of P1's module runner; not in the comparison)

integration-cold v-cold B exit=0 staticImportsPatchLines=0 rpcFetches=28077 prefetchIssued=48610 prefetchUsed=48610 | 57 passed (57)
integration-cold v-cold A exit=0 staticImportsPatchLines=0 rpcFetches=28077 prefetchIssued=0 prefetchUsed=0 | 57 passed (57)
integration-warm v-warm B exit=0 staticImportsPatchLines=6 rpcFetches=28077 prefetchIssued=48700 prefetchUsed=48700 | 57 passed (57)
unit-cold v-cold B exit=0 staticImportsPatchLines=0 rpcFetches=4961 prefetchIssued=5312 prefetchUsed=5312 | 267 passed (267)
unit-cold v-cold A exit=0 staticImportsPatchLines=0 rpcFetches=4961 prefetchIssued=0 prefetchUsed=0 | 267 passed (267)
unit-warm v-warm B exit=0 staticImportsPatchLines=5 rpcFetches=4961 prefetchIssued=2599 prefetchUsed=2599 | 267 passed (267)
unit-warm v-warm B exit=0 staticImportsPatchLines=5 rpcFetches=4961 prefetchIssued=42 prefetchUsed=42 | 267 passed (267)
unit-warm v2-warm B exit=0 staticImportsPatchLines=6 rpcFetches=4961 prefetchIssued=5277 prefetchUsed=5277 | 267 passed (267)
unit-warm v2-warm B exit=0 staticImportsPatchLines=6 rpcFetches=4961 prefetchIssued=5344 prefetchUsed=5344 | 267 passed (267)
