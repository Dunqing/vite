## Load per file (ms), per rep

| variant            | load per rep               | mean  | load excl. prescan wait per rep | mean  |
| ------------------ | -------------------------- | ----- | ------------------------------- | ----- |
| C-24-12149         | 159.7, 157.0, 153.0, 161.8 | 157.9 | 159.7, 157.0, 153.0, 161.8      | 157.9 |
| C2-24-12149        | 155.0, 152.4, 161.8, 162.3 | 157.9 | 155.0, 152.4, 161.8, 162.3      | 157.9 |
| N-24-12149         | 145.8, 137.0, 145.7, 142.2 | 142.7 | 145.8, 137.0, 145.7, 142.2      | 142.7 |
| N-24-12149-prescan | 155.7, 150.6, 150.4, 159.5 | 154.0 | 128.7, 126.3, 125.5, 131.8      | 128.1 |

## Paired differences per rep (load ms/file)

- C2-24-12149 − C-24-12149: -4.7, -4.6, +8.8, +0.5 (mean -0.0)
- N-24-12149 − C-24-12149: -13.9, -20.0, -7.3, -19.6 (mean -15.2)
- N-24-12149-prescan − C-24-12149: -4.0, -6.4, -2.6, -2.3 (mean -3.8)
- N-24-12149-prescan − N-24-12149: +9.9, +13.6, +4.7, +17.3 (mean 11.4)
- N-24-12149-prescan − N-24-12149 (prescan wait excluded): -17.1, -10.7, -20.2, -10.4 (mean -14.6)

## N: server time per payload (ms), lock per compileEntry (ms), all reps pooled

| variant            | payloads | server mean | p50 | p90  | p99   | lock wait mean | p50 | p90 | p99  | hold mean | p90  | scan mean | render mean | first visits (scan > 0.05 ms) | their wait mean | their hold mean | repeat visits wait mean | repeat hold mean |
| ------------------ | -------- | ----------- | --- | ---- | ----- | -------------- | --- | --- | ---- | --------- | ---- | --------- | ----------- | ----------------------------- | --------------- | --------------- | ----------------------- | ---------------- |
| N-24-12149         | 2884     | 14.7        | 7.1 | 35.9 | 123.5 | 2.1            | 0.0 | 3.9 | 43.5 | 8.4       | 21.4 | 4.4       | 4.0         | 3316                          | 2.3             | 11.5            | 1.9                     | 3.6              |
| N-24-12149-prescan | 2884     | 9.1         | 2.0 | 24.5 | 81.2  | 1.5            | 0.0 | 1.9 | 38.6 | 6.0       | 13.7 | 1.7       | 4.2         | 2095                          | 1.3             | 5.9             | 1.5                     | 6.0              |

## Prescan startup

- rep 1: 307 files in 2.18 s, errors 0; lock hold 2089.1 ms (scan 1899.7, render 183.4)
- rep 2: 307 files in 1.99 s, errors 0; lock hold 1910.7 ms (scan 1734.2, render 171.6)
- rep 3: 307 files in 2.00 s, errors 0; lock hold 1918.5 ms (scan 1744.7, render 169.4)
- rep 4: 307 files in 2.23 s, errors 0; lock hold 2137.4 ms (scan 1951.3, render 180.0)
