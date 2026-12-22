# Why the module runner loads nuxt slower than `lazyImports`

Measured 2026-12-22 on Rolldown `61f68d34`, Vite `833c1f0` and Vitest #12149 `4e8041b` with the scripts-pull patch: nuxt
`unit`, the 306 timed files, 4 workers, 4 vCPU, Node v24.22.3. N = module runner, V = `lazyImports`. All values are ms
per test file unless stated. N−V is positive when the runner is slower.

## Answer

The runner's load is **+20.0 ms per file** (standard error 3.5, 10 rounds in two sets). Two causes cover it:

1. **Delivering the runner's responses, about +14 ms.** A file's responses total 1156 KB under N and 74 KB under V. Over
   half of N's is source maps. V sends mostly file names and the worker reads the code from disk; N sends code and map
   through the process channel. The main process is also busier, so requests wait longer before it picks them up.
2. **Work `lazyImports` skips, about +11 ms of import time.** Both sides receive the same graph (47 modules), but V runs
   30 modules and loads 61 native files, where N runs 47 and loads 78.

The runner gets back about 8 ms: its server time is 3.6 ms lower, and the rest of its import is about 4 ms cheaper.

This replaces the earlier explanation (first-visit scans under the engine lock). Those scans cost time, but `lazyImports`
spends slightly more in the server for the same files, so they do not explain the gap.

## Accounting

| Part of the gap                                     | N−V       | How it is known                                                          |
| --------------------------------------------------- | --------- | ------------------------------------------------------------------------ |
| Request waiting to be picked up by the main process | +4.7      | measured: timestamps in both processes, 2 runs per side                  |
| Server time (scan, render / transform, graph walk)  | −3.6      | measured, same runs                                                      |
| Response: serialize, send, receive, parse           | +9.6      | measured, same runs                                                      |
| Fetch wait not matched by those runs                | +2.0      | +12.7 in the 10 rounds against +10.7 from the timestamps                 |
| Modules and externals that V does not run           | +11.4     | measured on V: import rises by 11.4 (SE 1.9) with laziness off, 3 rounds |
| Everything else in import and setup                 | −4.1      | inferred by subtraction from +7.3                                        |
| **Load**                                            | **+20.0** | uninstrumented, SE 3.5                                                   |

Each part has an error of a few ms, so the unexplained remainder is the two inferred or unmatched rows, not zero.
`lazyImports` with laziness off is +8.6 (SE 3.0) in load, less than in import, because its fetch wait drops by 2.8.

**Are "import" and "fetch wait" comparable?** Yes. Both sides count fetch wait as the time the worker waits on module
requests, and import as collect time minus that. V measures the union of overlapping requests; N sums them, but its
requests did not overlap enough to matter: summed request time matches the reported fetch wait on both sides
(48.4 against 49.8 on N, 37.7 against 37.9 on V). Not counted as fetch wait on either side: resolving, and on N the
server's answer for a computed `import()`.

## Measurements

Uninstrumented, tests running (`variants.txt`; each set compares only within itself):

| Set         | Side                                  | Fetch wait | Import | Setup | Load  | Load against V (SE) |
| ----------- | ------------------------------------- | ---------- | ------ | ----- | ----- | ------------------- |
| f, 5 rounds | V                                     | 32.4       | 84.5   | 33.9  | 150.9 |                     |
|             | N                                     | 45.2       | 93.1   | 35.0  | 173.3 | +22.4 (3.3)         |
|             | N, maps dropped before sending        | 41.3       | 92.4   | 35.6  | 169.3 | +18.4 (2.6)         |
| x, 5 rounds | V                                     | 36.0       | 98.4   | 39.5  | 173.9 |                     |
|             | N                                     | 48.6       | 102.9  | 39.9  | 191.4 | +17.5 (6.3)         |
|             | N, code and map handed over in a file | 42.9       | 99.4   | 38.2  | 180.5 | +6.6 (4.7)          |
| e, 3 rounds | V                                     | 35.4       | 85.7   | 34.3  | 155.4 |                     |
|             | V, everything runs (laziness off)     | 32.6       | 97.0   | 34.3  | 164.0 | +8.6 (3.0)          |

- **Handing the payload over in a file:** fetch wait −5.7 (SE 1.5) against N; load −10.9 (SE 8.5), so the load gain
  itself is not beyond the noise. The worker did not load the map, so this is the best case for a map read on demand.
- **Dropping only the maps:** fetch wait −3.8 (SE 0.9); load −4.1 (SE 2.6).
- Both of those variants fail one test, `dev-hooks-plugin.test.ts`, because the map is missing. N itself passes it.
- **Without tests running** (`-t` matching nothing, 3 rounds) N−V is only +2.8 (SE 3.4). Two things differ there: the
  channel and the main process are less busy, and in a few files that load a large graph first, V waits up to a second
  longer. The laziness effect stays (+10.6, SE 1.7). About 7 of it comes from V loading only the used files of packages
  without side effects, the rest from skipped modules.

What each side loads per file (`load-counts.txt`, mean and median, 304 files that go through the runner):

|                         | N          | V         |
| ----------------------- | ---------- | --------- |
| Module requests         | 2.4 (2)    | 2.1 (2)   |
| Response KB             | 1156 (444) | 74 (32)   |
| of which source maps KB | 595 (234)  | 0         |
| Modules received        | 47.5 (31)  | 46.7 (30) |
| Modules run             | 46.8 (30)  | 29.5 (16) |
| Native files loaded     | 77.7 (49)  | 60.6 (21) |

With laziness off, V loads 74.4 native files and runs 46.4 modules, close to N. Response KB is the size as JSON text, an
approximation of what the channel carries.

CPU in the worker during load, by owner (`cpu-split.txt`, one profiled run per side over all 306 files):

| Owner                                             | N    | V    | N−V   |
| ------------------------------------------------- | ---- | ---- | ----- |
| Node's module loader (native files)               | 77.4 | 58.4 | +19.0 |
| Native module code                                | 29.0 | 26.2 | +2.8  |
| Runner or module loader, payload compile included | 23.9 | 35.6 | −11.7 |
| of which compiling scripts                        | 15.9 | 11.1 | +4.8  |
| Bundled module code                               | 4.3  | 2.3  | +2.0  |
| Rest of Vitest                                    | 13.9 | 8.9  | +5.0  |
| Process channel                                   | 6.8  | 2.8  | +4.0  |
| Garbage collection                                | 11.5 | 10.5 | +1.0  |

Use this table for proportions only. The profiled gap is +26.8, with fetch wait +12.9 as in the plain runs but import
+13.8 instead of +6.6: profiling makes loading native files dearer. In the main process (`main-split.txt`) the runner
costs more in native calls (+10.9), starting workers (+7.9) and garbage collection (+5.7), and saves about as much in JS
transforms and parsing. That it delays requests is inferred from this. Mock preparation (0.4 ms) and setup files (+0.7)
do not matter; source maps cost their transport here, and their decoding shows up in test time (`../nuxt-test-time/`).

By graph size (set f): fewer than 20 modules +14.6 (136 files, two thirds of it fetch wait), 20–79 modules +40.3 (110
files, import +23.6: N loads 67 native files, V 36), 80 or more +4.9 (58 files, where one payload saves V's per-module
work). The 30 files with the largest gaps are 111 ms apart on average and have both causes: 106 native files
against 63, and 19 ms of channel work against 3.

## Possible fixes (none built)

| Fix                                                                            | Gain per file                                           | Size                       | Where                 |
| ------------------------------------------------------------------------------ | ------------------------------------------------------- | -------------------------- | --------------------- |
| Hand payloads to the worker as temp files; read the map only for a stack trace | 6 in fetch wait (measured), up to 11 in load (noisy)    | 100–150 lines, about a day | Vitest                |
| Run modules without side effects, and their externals, only when read          | up to 9 (measured on V, not on N)                       | large, 1–2 weeks           | Rolldown              |
| Smaller or cached payload scripts                                              | at most 5 of CPU (inferred)                             | unknown                    | Rolldown and V8 cache |
| Let requests skip waiting on a scan (`../../render-reuse/LOCK-DESIGN.md`)      | 3–7 (older estimate); would not close a gap in delivery | lock redesign              | Rolldown              |

Recommendation: only the first. It fits with decoding the map per module, proposed in `../nuxt-test-time/`, since both
change how the worker gets the map. The runner would still be about 7 ms per file behind. The second is what the removed
`lazyEvaluation` started, but that option left externals eager (a payload loads them before any module runs), and
externals are most of the cost here. It was not timed on nuxt.

## Files

`variants.txt`, `fetch-split.txt`, `cpu-split.txt`, `main-split.txt`, `load-counts.txt`: the summaries.
`runs/`: phase times per file (`phases`), request times (`requests`), counts, CPU profiles.
`scripts/`: `variants.sh` (rounds), `profile-full.sh`, `load-preload.cjs` (request, count and profile capture) and the
summary scripts. `vitest-dist-experiments.patch` holds the local switches (`V_EAGER`, `V_NOPROV`, `N_NOMAP`, `N_FILE`)
for Vitest's built files; it was taken out again after the runs.
