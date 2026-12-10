# Prescan of nuxt's test graphs (option B) and Rolldown's bundler lock timing

This experiment follows `INVESTIGATION.md`. It asks whether N's per-file server cost on nuxt `unit` comes from
first-visit scans waiting on the engine-wide bundler lock.

Measured 2026-12-10, about 02:52–03:15 UTC, in the same container as `INVESTIGATION.md` (Node v24.22.3).

- **Rolldown:** Dunqing/rolldown `wip/dev-module-runner-lock-timing` `162eec02`. That is `1f268ae3` plus the
  env-gated lock timing, built as a release binding and copied into `dist/`.
- **Vitest and Vite:** Vitest #12149 `4e8041b` (with the patches in `scripts/`) and Vite M (`b0fee68` + the
  ssr-chunk-cache diff).
- **Sides and order:** C, C2 (A/A), N and N+prescan, all on the same builds, 4 interleaved reps on the 306 timed
  files.
- **Flags:** `--maxWorkers=4 --no-fsModuleCache` and `LOCK=1 PROFILE=1` (`scripts/exp-nuxt.sh`).
- **Data:** `investigation/exp3-prescan-lock/`; summary from `scripts/exp3-summ.mjs`.

**Prescan.** With `RMR_PRESCAN` set (`scripts/patch-vitest-prescan.mjs`), the server scans every graph before it
serves the first payload. It calls `compileEntry("<file>?rolldown-lazy=1")` from one client, in turn, for each
file in `prescan-list.txt`: the setup file plus the 306 test files. Every payload request waits for the prescan.

## Result

- **The scans:** removing the first-visit scans of the test files' graphs from the per-file path saves 14.6 ms of
  load per file.
- **The startup cost outweighs that:** the prescan takes 2.0–2.2 s, and the first 4 workers wait for it. Counted
  in, N+prescan is 11.4 ms per file slower than N.
- **Lock wait is not the main cost:** in the lock records, wait is about 20% of lock time and hold is 80%. Hold
  splits roughly evenly between scan and render. Render is per client and isn't affected by the prescan.

| Side      | Load ms/file per rep       | Mean  | Mean without the prescan wait |
| --------- | -------------------------- | ----- | ----------------------------- |
| C         | 159.7, 157.0, 153.0, 161.8 | 157.9 | –                             |
| C2 (A/A)  | 155.0, 152.4, 161.8, 162.3 | 157.9 | –                             |
| N         | 145.8, 137.0, 145.7, 142.2 | 142.7 | –                             |
| N+prescan | 155.7, 150.6, 150.4, 159.5 | 154.0 | 128.1                         |

Paired per rep:

- **C2−C:** −4.7, −4.6, +8.8, +0.5. The A/A spread is ±9 ms.
- **N−C:** −13.9, −20.0, −7.3, −19.6 (mean −15.2), beyond A/A in 3 of 4 reps.
- **N+prescan − N:** +9.9, +13.6, +4.7, +17.3 (mean +11.4).
- **N+prescan − N, without the prescan wait:** −17.1, −10.7, −20.2, −10.4 (mean −14.6), beyond A/A in 4 of 4 reps.

"Without the prescan wait" subtracts, for each file that waited for the prescan, its setup payload's fetch time
minus that payload's own server time.

All runs passed 306 files and 4545 tests. N rep 3 exited 1 on one unhandled rejection. A test's temp directory
(`/tmp/nuxt-layer-aliasing-*`) was removed while Vite's dependency optimizer was still writing into it. That is a
race in the test, unrelated to the runner.

## Bundler lock, per compileEntry

`ROLLDOWN_DEV_LOCK_TIMING` records each `compileEntry` (`registerClient` doesn't take the lock). The table pools
4 runs per side, prescan client excluded. Times are in ms.

| Side      | compileEntry | Wait mean | Wait p50 / p90 / p99 | Hold mean | Hold p90 | Scan mean | Scan p50 / p90 / p99 | Render mean | Render p50 / p90 / p99 |
| --------- | ------------ | --------- | -------------------- | --------- | -------- | --------- | -------------------- | ----------- | ---------------------- |
| N         | 5396         | 2.1       | 0.0 / 3.9 / 43.5     | 8.4       | 21.4     | 4.4       | 1.65 / 9.65 / 38.7   | 4.0         | 0.20 / 10.1 / 66.4     |
| N+prescan | 5394         | 1.5       | 0.0 / 1.9 / 38.6     | 6.0       | 13.7     | 1.7       | 0.00 / 4.52 / 20.3   | 4.2         | 0.21 / 10.5 / 70.3     |

Per run (306 test files), in seconds, with ms per test file in parentheses:

| Side      | Wait       | Hold         | Scan        | Render      |
| --------- | ---------- | ------------ | ----------- | ----------- |
| N         | 2.88 (9.4) | 11.39 (37.2) | 5.91 (19.3) | 5.44 (17.8) |
| N+prescan | 1.96 (6.4) | 8.08 (26.4)  | 2.33 (7.6)  | 5.70 (18.6) |

- **Payload count:** each run makes about 1349 `compileEntry` calls, one per client and entry. The runner profile
  counts 721 payloads that load needs: the setup file, the test file, and the dynamic imports reached during import.
  The other ~628 are `import()` calls made while the tests run. Those count in test time, not load, and the
  profile's `serverList` misses them. The lock records are the complete count.
- **Remaining scans:** the prescan leaves 2.3 s of scans per run. The prescan list holds only the test files and
  setup file, not the lazy chunks that tests `import()` at runtime, so those are still first visits.
- **Server time per payload:** the profile's `serverList` gives 14.7 ms mean for N (p50 7.1, p90 35.9, p99 123.5)
  and 9.1 ms for N+prescan (p50 2.0, p90 24.5, p99 81.2). The RPC's `compileEntry` takes about 4 ms per payload
  more than the lock's wait plus hold. That remainder is the binding call and output conversion; I didn't break it
  down.
- **Prescan startup:** 307 graphs in 2.18, 1.99, 2.00 and 2.23 s, with no errors. The lock is held 1.91–2.14 s of
  that: scan 1.73–1.95 s, render 0.17–0.18 s.

## Conclusions

- **Most of the 20–35 ms is not recovered.** The prescan removes 14.6 ms of load per file. That is about what the
  lock records predict: scan falls 11.7 ms per file and wait 3.0. It cannot pay for itself here: 2 s of startup
  that the first wave waits on costs more than it saves over 306 files on 4 workers.
- **The remaining server time is mostly hold, not wait.**
  - Hold is 26–37 ms per file, against 6–9 ms of wait.
  - The lock's waits have a tail (p99 39–44 ms), as the Rolldown worker's hypothesis predicts, but the median is 0.
  - Render is about 18 ms per file on both sides. It is the largest single part once scans are gone: every fresh
    client renders its whole graph (p99 66–70 ms for a large one).
- **Option A's ceiling is the wait.** Option A would let renders and compiles of already-scanned graphs proceed
  without waiting on an in-flight scan. Its gain is capped by the wait: 9.4 ms per test file per run on N, across
  load and test time.
  - The prescan's −3 ms of wait suggests only part of that is waiting behind scans.
  - Rough estimate: 3–9 ms per file of load, roughly 2–6% of N's load and well under 1% of wall time.
- **A larger target is render reuse.** Reusing rendered module code across clients, rather than rendering the whole
  graph for each fresh client, targets the ~18 ms per file of render. Scan caching across clients mostly works
  already: repeat visits scan about 0 ms.
