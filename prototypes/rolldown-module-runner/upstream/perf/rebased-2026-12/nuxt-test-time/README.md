# nuxt: does the module runner make the tests themselves slower?

2026-12-22, 05:33–06:25 UTC. Classic (C) against the module runner (N) on Rolldown `61f68d34`, same machine, Vite and
Vitest as `../README.md`. 12 pairs, a number fixed before any result was seen, order swapped every pair, one discarded
warm-up each, nothing else running. Script: `scripts/nuxt-pairs.sh`; tables: `summary.md`, `per-file.txt`.

## Answer

**Not in total.** Over the suite neither the time inside tests nor the wall time is slower beyond the noise. The +59 ms
per file seen in the 5-round benchmark did not repeat.

| metric               | C      | N      | N−C mean | standard error | 95% interval | N higher in |
| -------------------- | ------ | ------ | -------- | -------------- | ------------ | ----------- |
| wall s               | 115.4  | 112.3  | −3.2     | 1.9            | −7.3 to +0.9 | 4 of 12     |
| load ms/file         | 220.7  | 178.5  | −42.3    | 3.1            | −49 to −36   | 0 of 12     |
| tests ms/file        | 1051.2 | 1038.4 | −12.9    | 19.5           | −56 to +30   | 7 of 12     |
| load + tests ms/file | 1271.9 | 1216.8 | −55.1    | 21.7           | −103 to −7   | 3 of 12     |
| main peak RSS MB     | 782    | 861    | +79      | 5              | +68 to +90   | 12 of 12    |

What this can detect: a difference in tests of about 60 ms per file (6%) and in wall of about 6 s (5%), with 80% power.
Anything smaller stays open. The means lean on two pairs (6 and 7: −150 and −122 ms in tests) in which classic ran slow;
the
median pair is +7 ms. Leaving out the three pairs with a slow classic run (6, 7, 10; chosen after seeing the data, so only
indicative) gives +22 ms, standard error 8, in line with the per-file result below. So this is no evidence of an end-to-end gain on nuxt either: the wall interval includes zero.

**But many files are slower.** Test time is higher under N in 202 of 306 files, beyond 2.2 standard errors in 73, and
lower beyond that in 11. The amounts are small (median +1.6 ms; the 73 files add up to +5.9 s of worker time, 19 ms per
file over the suite) and disappear in the total because a few files that run for 5–40 s of builds vary by seconds and
were faster on average (`builder.test.ts` −2.3 s, beyond its noise; the rest within noise).

One of 26 runs had a failed test: pair 10, classic, `nitro-server/test/hooks-compat.test.ts`. The run is kept.

## Cause of the per-file slowdown

Reproduced with one worker on 12 of the affected files (`lazyImports`, tried on 5 of them, behaves like classic).

1. **The first stack trace decodes the source map of the whole payload** (measured). Vite's interceptor formats
   `error.stack`; for a payload frame it parses and decodes that payload's map, which holds the file's whole graph.
   Classic decodes one module's map. Timed inside the interceptor over the full suite, once per side: **17.7 ms per file
   under N, 7.5 under C**, so +10 ms on average, all of it in the ~100 files that read a stack at all (up to +130 ms).
   Of the 12 files,
   11 were slower under N; with map lookup turned off locally the difference goes away in 6 of them, shrinks in 2
   (`replace`, `legacy-storage`) and stays in 3 (`runtime-config`, `scan-suffixes`, `postcss`).
2. **`import()` during a test does more under N** (measured on two files, not sized over the suite). A computed `import()`
   asks the server on every call, even for a module already loaded: `scan-suffixes.test.ts` makes 14 such requests, 2 ms
   each, where classic makes one. In `runtime-config.test.ts` one `import()` pulls a 112 KB payload where classic fetches one module
   of 330 bytes.

| file (one worker, median of 6) | tests C ms | N−C  | N without maps − C |
| ------------------------------ | ---------- | ---- | ------------------ |
| vite-server/ssr                | 35         | +108 | −7                 |
| nitro-server/runtime-config    | 54         | +79  | +75                |
| vite/replace                   | 72         | +69  | +19                |
| vite/optimize-deps             | 767        | +64  | −18                |
| nitro-server/legacy-storage    | 61         | +54  | +31                |
| nitro-server/scan-suffixes     | 85         | +38  | +41                |
| nuxt/components-transform      | 33         | +27  | −3                 |
| nuxt/virtual                   | 60         | +24  | −3                 |
| nuxt/component-names           | 27         | +15  | +1                 |
| webpack/postcss                | 60         | +14  | +13                |
| nuxt/prehydrate                | 19         | +11  | 0                  |
| nuxt/update-runtime-config     | 1070       | −59  | −170               |

## Possible fixes (estimates, nothing built)

- Decode only the part of the map that holds the frame's module: up to 10 ms per file on nuxt, more where tests throw often. Either
  the Rolldown runner hands out a map per module (it knows each factory's lines), or Vite's interceptor decodes
  lazily. About 0.5–1 day, in Rolldown or Vite.
- Remember a computed `import()`'s resolution per importer and specifier until an edit arrives: 2 ms per repeated
  call. Rolldown runner, a few hours. `design.md` lists the round trip as a known cost, because a later file can change
  the result.
