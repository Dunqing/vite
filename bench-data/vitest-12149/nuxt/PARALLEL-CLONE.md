# Rolldown's parallel AST clone (`a0cb2b9c`) on nuxt `unit`

Measured 2026-12-10, about 03:57–04:26 UTC, in the same container as `PRESCAN.md` (4 vCPU, Node v24.22.3). The runs
used the method of `PRESCAN.md` without the prescan and without the lock-timing build.

- **Timed set and flags:** the 306 files in `timed-files.txt`, `--maxWorkers=4 --no-fsModuleCache`.
- **Vitest and Vite:** Vitest #12149 `4e8041b` with the patches in `scripts/`, and Vite M (`b0fee68` + the
  ssr-chunk-cache diff).
- **Sides:** C, C2 (A/A), N on Rolldown `1f268ae3` and N on `a0cb2b9c` (Dunqing/rolldown feat/dev-module-runner,
  one commit on `1f268ae3` that parallelizes the AST clone in render).
- **Runs:** 5 interleaved reps per side (`scripts/exp-nuxt.sh`, `PROFILE=1`).
- **Data:** `investigation/exp4-parallel-clone/`.

**Bindings.** Both are plain release bindings, built from the same checkout and saved
(`investigation/exp4-parallel-clone/bindings.sha256`). Before each run, `exp-nuxt.sh` copies the side's binding
into Rolldown's `dist/` and checks the copy with `cmp`. C and C2 run on `1f268ae3`. Each run's binding is
recorded in `results.jsonl`.

## Result

The parallel clone lowers N's server time per payload by about 1.1 ms (−7%), lower in 4 of 5 reps. Load per file
falls by 2.4 ms on average, which is inside the A/A spread. The gain is not established at the load level on nuxt.

| Side          | Load ms/file per rep              | Mean  |
| ------------- | --------------------------------- | ----- |
| C             | 153.6, 149.2, 153.7, 151.2, 154.7 | 152.5 |
| C2 (A/A)      | 152.0, 158.5, 153.6, 160.8, 158.1 | 156.6 |
| N, `1f268ae3` | 129.7, 143.0, 141.1, 147.6, 151.3 | 142.5 |
| N, `a0cb2b9c` | 133.7, 136.9, 137.5, 152.3, 140.4 | 140.2 |

Paired per rep:

- **C2−C:** −1.6, +9.2, −0.2, +9.6, +3.5. The A/A spread is −1.6 to +9.6 ms.
- **N(`a0cb2b9c`) − N(`1f268ae3`):** +4.0, −6.1, −3.5, +4.7, −10.9 (mean −2.4). Only rep 5 lies outside the A/A
  spread.
- **N(`1f268ae3`) − C:** −23.9, −6.3, −12.7, −3.6, −3.4 (mean −10.0).
- **N(`a0cb2b9c`) − C:** −19.9, −12.4, −16.2, +1.1, −14.3 (mean −12.3).

## Server time per payload

From the runner profile (`serverList`). This counts the payloads of load, 721 per run, not the `import()`
payloads made while tests run.

| Side          | Payloads (5 runs) | Mean ms | p50 | p90  | p99   | Mean per rep                 |
| ------------- | ----------------- | ------- | --- | ---- | ----- | ---------------------------- |
| N, `1f268ae3` | 3605              | 14.8    | 7.2 | 36.3 | 114.2 | 13.0, 14.2, 15.0, 15.4, 16.4 |
| N, `a0cb2b9c` | 3605              | 13.7    | 6.9 | 33.3 | 111.3 | 12.9, 13.0, 13.4, 15.6, 13.6 |

- **Per rep:** `a0cb2b9c` − `1f268ae3` is −0.1, −1.2, −1.6, +0.2, −2.8 ms (mean −1.1), lower in 4 of 5 reps.
- **Per test file:** that is about 2.6 ms, which fits the −2.4 ms change in load.
- **Against the local result:** Rolldown's local result was −23% on a repeat `compileEntry` on an idle machine. Here
  the 4 workers share the 4 cores with the server, and render is only part of server time (`PRESCAN.md`: about
  4 ms of a 14.7 ms payload).

## Test results

| Side          | Runs | Files                                               | Tests                                 |
| ------------- | ---- | --------------------------------------------------- | ------------------------------------- |
| C             | 5    | 306 passed in 4 runs; 1 failed, 305 passed in rep 3 | 4545 passed, 8 skipped (passing runs) |
| C2            | 5    | 306 passed                                          | 4545 passed, 8 skipped                |
| N, `1f268ae3` | 5    | 306 passed                                          | 4545 passed, 8 skipped                |
| N, `a0cb2b9c` | 5    | 306 passed                                          | 4545 passed, 8 skipped                |

C rep 3's failure was in `packages/nuxt/test/cache.test.ts`, test "buildCache > should rebuild the client when its
cached state is from another nuxt version". The assertion compared two HTML strings. It ran on the classic side,
with no Rolldown runner involved, and passed in the other 19 runs, so it is a flaky test. Its load numbers are kept.
