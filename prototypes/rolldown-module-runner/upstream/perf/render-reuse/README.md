# Render reuse and engine lock: nuxt breakdown and timing on Rolldown e5bb04d4

Measured 2026-12-10, 15:58–17:55 UTC by the container clock, in a Claude Code cloud container: 4 vCPU, 15 GB RAM,
Node v24.22.3, otherwise idle during timing.

## Result

- **The cross-runner render cache already exists and works.** It came with the rebase onto rolldown main
  (rolldown#11953, `crates/rolldown/src/hmr/render_cache.rs`): factories keyed by stable id, stamp and the
  `factory_inputs` hash, an LRU capped at 64 MB, and the last 8 finished payloads. On nuxt `unit` it serves 93.6% of
  factories; the misses are the first render of each of ~1,222 unique modules, with 0 evictions and about 38.5 MB at
  its peak (its own estimate). Render left per test file is ~5 ms. `bench/RENDER-REUSE.md`'s 10–13 ms estimate was
  made on the old protocol, before this cache. Nothing was built for render reuse.
- **N's remaining server cost on nuxt is first-visit scans under the engine lock**: hold ~29 ms per file, of which
  scan ~22 and render ~5; wait 5.5–9 ms. The lock redesign that would let pulls skip waiting on a scan is
  sized in `LOCK-DESIGN.md` and not built: ceiling 3–7 ms per file, ~600–1,200 lines, a merge-retry path on the scan
  cache.
- **The cheap lock fix (`ea1598b8`) has no measurable effect.** It drops a second bundler-lock acquisition from
  each `renderModuleRunnerEntry`. NR−N load per file: nuxt +6, −6, +9, +12, −6 (mean +3; A/A spread −7 to +2);
  svelte.dev +6, +53, +31, +8, −35 (mean +13; A/A spread −73 to +56). Lock waits in the traces were noisy (6.8 and
  9.1 ms on the base, 5.5 on the fix), and a FIFO lock mostly moves the wait from one acquisition to the other.

### nuxt `unit` (306 timed files, `--maxWorkers=4`), Rolldown e5bb04d4

Every run passed 306 files and 4545 tests (8 skipped). Load = setup + collect per test file; r0 is a discarded
warm-up. From `nuxt/summary.md`:

| Side                       | Wall s mean (min–max)  | Load ms/file | Import ms/file | Fetch wait ms/file | Main-process peak RSS MB (mean, min–max) |
| -------------------------- | ---------------------- | ------------ | -------------- | ------------------ | ---------------------------------------- |
| C classic                  | 114.64 (107.56–124.59) | 215          | 124.3          | 59.9               | 780 (770–789)                            |
| C2 classic (A/A)           | 116.84 (111.16–121.89) | 212          | 122.9          | 59.7               | 784 (757–808)                            |
| V #12149 `lazyImports`     | 116.42 (107.81–123.33) | **167**      | 92.9           | 35.5               | 788 (772–809)                            |
| N module runner, e5bb04d4  | 114.13 (111.31–118.97) | 178          | 98.0           | 43.9               | 857 (841–892)                            |
| NR module runner, ea1598b8 | 116.56 (115.18–118.47) | 181          | 98.1           | 45.5               | 857 (841–890)                            |

| Pair | Load ms/file per round (r1–r5) | Mean |
| ---- | ------------------------------ | ---- |
| C2−C | −7, +2, −0, −3, −3             | −2   |
| V−C  | −76, −32, −41, −45, −46        | −48  |
| N−C  | −61, −25, −24, −39, −33        | −36  |
| NR−C | −55, −31, −15, −27, −39        | −33  |
| N−V  | +15, +6, +17, +6, +14          | +12  |

N is 36 ms per file faster than classic and 12 ms slower than V, beyond the A/A spread in every round. Wall time
does not differ beyond the A/A spread on any side. The main process (Vite server plus Rolldown's dev engine) peaks
~75 MB higher under N than C or V. A build without the render cache was not made, so its share is only the cache's
own estimate, ~38.5 MB.

### svelte.dev (8 timed files in 3 projects), Rolldown e5bb04d4

Every run passed 8 files and 93 tests. From `svelte.dev/summary.md`:

| Side | Wall s mean (min–max) | Load ms/file | Fetch wait ms/file |
| ---- | --------------------- | ------------ | ------------------ |
| C    | 10.48 (9.77–11.45)    | 1114         | 753                |
| C2   | 9.29 (8.67–9.97)      | 1116         | 757                |
| V    | 9.03 (8.24–9.46)      | 846          | 557                |
| N    | 7.54 (7.09–7.93)      | **481**      | 120                |
| NR   | 6.81 (6.15–7.90)      | 494          | 140                |

N−C load is −559 to −715 ms per file and N−V −306 to −427, beyond the A/A spread (C2−C, −73 to +56) in every
round. NR's lower wall mean is within run-to-run noise: its load and fetch wait are not lower than N's.

## nuxt breakdown (traced runs)

Tracing build: Dunqing/rolldown `wip/dev-module-runner-render-reuse` (`97f23a70` = fix `31988688` + tracing; the
base runs used the same tracing on 5c4ad564), release bindings, `RD_LOG=hmr_render_cache=debug,dev_lock=debug`,
one N run each, 306/306 files passing. Per test file (`trace/summary.txt`, raw events in `trace/*.trace.gz`):

| Run (Rolldown)           | Pulls | Payload-cache hits | Factories requested / rendered | Cache peak | Render | Scan | Lock hold | Lock wait |
| ------------------------ | ----- | ------------------ | ------------------------------ | ---------- | ------ | ---- | --------- | --------- |
| 5c4ad564 + tracing, 1    | 1344  | 294                | 19,207 / 1,228                 | 38.5 MB    | 5.6    | 22.4 | 29.0      | 6.8       |
| 5c4ad564 + tracing, 2    | 1345  | 325                | 19,208 / 1,228                 | 38.5 MB    | 5.2    | 22.8 | 28.9      | 9.1       |
| 31988688 (fix) + tracing | 1345  | 331                | 19,208 / 1,228                 | 38.5 MB    | 5.1    | 23.4 | 29.6      | 5.5       |

"Render" is the time `render_payload` takes when the finished-payload cache misses: cache lookups, the misses'
renders, the join and the source map JSON. "Scan" is `scan_lazy_routes`, i.e. first visits through Vite's plugin
pipeline. These traced runs used the old all-tests entry on 5c4ad564 builds, before e5bb04d4.

## Builds and setup

- Rolldown (N): Dunqing/rolldown `feat/dev-module-runner` `e5bb04d4`, release binding (`build-binding.ts --release`),
  JS dist built from `ea1598b8` (same JS as e5bb04d4). NR: `ea1598b8` = e5bb04d4 + the fix, release binding,
  same dist. C, C2 and V use the N binding. The binding is copied into `dist/` before each run (`*.bin`, `bins.txt`
  record its md5); `NAPI_RS_NATIVE_LIBRARY_PATH` can't be used with nuxt, which loads its own napi packages.
- Vite `rolldown-canary` 833c1f0, Vitest #12149 4e8041b + the scripts-pull patch, runner config at `1489dca78`
  with the default **empty runner entry** (Rolldown adds each test file on first import; `ROLLDOWN_ENTRY_ALL_TESTS`
  unset). nuxt 5616c735, svelte.dev 7fb7bc77; workspace and configs as in `../svelte.dev/README.md` and
  `../nuxt/README.md`.
- Order: warm-up r0 plus 5 rounds of C C2 V N NR, rotated by one each round; nuxt, then svelte.dev. Scripts:
  `scripts/` (`rounds-nuxt-rr.sh` + `run-nuxt.sh`, which also samples the main vitest process's RSS every 200 ms;
  `rounds-svelte-rr.sh`); summaries by `bench-data/vitest-12149/scripts/summ.mjs` and `summ-svelte.mjs`.
- Not comparable with `../nuxt/` (5c4ad564, all-tests entry, an earlier run: N 161, V 149, C 194 ms/file). Classic
  was slower here too (215), so compare sides within one table only.
