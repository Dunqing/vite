# Vitest on nuxt `unit` with Rolldown's module runner (mock-heavy suite)

Measured 2026-12-09, about 09:31–10:27 UTC, in a Claude Code cloud container: 4 vCPU, 15 GB RAM, otherwise idle.
Node v22.23.5, pnpm 12.23.0. nuxt/nuxt `5616c735`, Vitest 5.1.2, `unit` project (node environment, Vite `ssr`),
79 test files with `vi.mock`. `vitest run --project unit --maxWorkers=4 --no-fsModuleCache`, forks pool.

## Result

On nuxt, Rolldown's module runner (N) lowers load per file by 36 ms (278 → 243 ms, −13%), beyond the A/A spread in
4 of 5 rounds. Wall time does not change: N−C is +1.9 s on average, mixed in sign and inside the A/A spread. The
svelte.dev result (−65% load per file, −38% wall) does not carry over to this suite. N is not ahead of the runner
prefetch (P): N−P load is −4 ms on average, mixed in sign.

| Side                     | Wall s mean (min–max)  | Load ms/file | Import ms/file | Fetch wait ms/file | Tests ms/file |
| ------------------------ | ---------------------- | ------------ | -------------- | ------------------ | ------------- |
| C classic                | 139.90 (137.07–146.61) | 278          | 176.0          | 65.8               | 1176          |
| C2 classic (A/A)         | 142.11 (136.79–144.07) | 283          | 179.2          | 65.9               | 1194          |
| P runner prefetch        | 139.65 (133.05–144.30) | 246          | 93.5           | 118.8              | 1193          |
| N Rolldown module runner | 141.76 (139.25–143.86) | 243          | 195.4          | 1.7                | 1210          |

| Pair | Wall s per round (mean)                    | Load ms/file per round (mean) |
| ---- | ------------------------------------------ | ----------------------------- |
| C2−C | +4.38, +4.44, −0.28, −3.15, +5.69 (+2.21)  | +17, +0, +12, −17, +10 (+4)   |
| P−C  | +4.29, +5.11, +0.40, −13.56, +2.56 (−0.24) | −19, −20, −20, −74, −27 (−32) |
| N−C  | +3.60, +1.57, +6.78, −3.52, +0.87 (+1.86)  | −37, −36, −12, −47, −45 (−36) |
| N−P  | −0.68, −3.54, +6.39, +10.04, −1.70 (+2.10) | −18, −17, +8, +27, −18 (−4)   |

- **A/A.** C2−C spans −3.2 to +5.7 s of wall and −17 to +17 ms of load per file. Wall differences of a few seconds
  are not established on this suite.
- **Why the gain is small here (reading of the phases, not separately measured).** Load is about 280 ms of a
  ~1.45 s file; test bodies take ~1.2 s per file. N removes the per-module fetch wait (66 → 2 ms; N's payload RPC is not
  counted by Vitest's fetch timer, so it lands in import), but its import phase is 19 ms longer than C's. Each side
  transforms the same ~1215–1230 ssr modules per run (`*.stats.json`).
- **Test results:** every timed run on every side: 323 files passed, 4806 tests passed, 8 skipped (24 of 24 runs).

## Scope: files passing on every side (the user's decision)

Only the 323 test files that pass on C, C2, P and N are timed (`scripts/timed-files.txt`). Excluded (4):

| File                                   | Why                                                                                                                                  |
| -------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------ |
| packages/nuxt/test/vapor-slot.test.ts  | `describe.skipIf(!supportsVapor)`: skipped on every side                                                                             |
| packages/kit/test/internal-esm.test.ts | N: a throwing `vi.doMock` factory ran when the subclass created mocks eagerly, outside the code's `try { await import() }` (2 tests) |
| packages/kit/test/module.test.ts       | N: a CommonJS external with `__esModule` + `exports.default` was not unwrapped as Vitest's external interop does (1 test)            |
| packages/nuxt/test/load-nuxt.test.ts   | N: a computed `import()` of a module with top-level await resolved before the body finished (1 test)                                 |

## Full-suite results per side (327 files, 4910 tests)

| Side | Run              | Files                           | Tests                             |
| ---- | ---------------- | ------------------------------- | --------------------------------- |
| C    | `trial/t1-C.log` | 326 passed, 1 skipped           | 4900 passed, 10 skipped           |
| N    | `trial/t9-N.log` | 323 passed, 3 failed, 1 skipped | 4894 passed, 6 failed, 10 skipped |

The `t9` build is the one timed. After the rounds, `t10` (Rolldown runtime of `1f268ae3`, C's external interop, lazy throwing mocks; not timed) matches C exactly. C2 and P run the same classic runner as C (P adds the prefetch); they were not run on the full suite separately, and
passed all 323 timed files in every round. History of N's failures and their causes: `CHECKPOINT-N-failures.md`.

## Builds and commits measured

| Side  | Vite                                                                                          | Vitest config                      | Env                               |
| ----- | --------------------------------------------------------------------------------------------- | ---------------------------------- | --------------------------------- |
| C, C2 | Dunqing/vite `b0fee68` + `vitest-rolldown-bundled/vite-b0fee68-ssr-chunk-cache.diff` (vite-M) | nuxt's own (+ bench plugin)        |                                   |
| P     | `b0fee68` + `435ab59`'s diff (vite-P)                                                         | nuxt's own (+ bench plugin)        |                                   |
| N     | vite-M                                                                                        | `scripts/vitest.runner.config.mts` | `VITEST_ROLLDOWN_MODULE_RUNNER=1` |

- **Rolldown (all sides):** rolldown/rolldown `cabdc773` + `prototypes/rolldown-module-runner/0001–0007` (runtime of
  Dunqing/rolldown feat/dev-module-runner `7003419a`), release binding. Both Vite builds' `rolldown` link to it;
  `scripts/rounds.sh` checks the link and the prefetch marker (P only) before every run.
- **Vitest 5.1.2** carries on every side: `scripts/patch-vitest5-rolldown-module-runner.mjs` (active only with the env
  var) and `scripts/patch-vitest-static-imports.mjs` (read only by P's runner). The runner subclass as measured is the
  version at `2fd8d234b` (`scripts/vitest-rolldown-runner.js` at that commit).
- **nuxt:** `scripts/nuxt-vitest.config.diff` (bench plugin) and `vitest.runner.config.mts` (N). The 58 fixtures were
  prepared beforehand, one at a time.
- **Order:** warm-up r0 (discarded), then 5 rotated rounds (`scripts/rounds.sh`). Load per file = setup + collect
  (`scripts/phase.mjs`). Data: `runs/` (`results.jsonl`, per-run logs, phases, stats; `summary.md`).

## Vitest 5.1.2 port of the module runner integration

From the Vitest 4.1.8 patch in `bench-data/vitest-rolldown-module-runner`, plus what nuxt needed:

1. Setup files of the bundled environment go through the test file's runner and are entries; files of other
   environments (`happy-dom` → `client`) stay classic.
2. Vitest's `resolve` RPC applies `resolve.alias` in a bundled environment (Vite runs it as a native Rolldown plugin
   there, which the JS plugin container skips), so `vi.mock('#alias')` registers the resolved file.
3. `vi.importActual`/`importMock` of externals and builtins not loaded yet; the mocks of an actual module's dependencies
   are created before it runs; externals are re-registered after `vi.resetModules()`.
4. N's `external` keeps only `.js/.mjs/.cjs/.node/.wasm` under node_modules external, as Vitest's classic
   externalization does.
5. Ported from the other workers: unresolved imports and throwing package imports left to the runtime, absolute
   `vi.mock` paths, `externalErrors`, and the `rolldownRunnerResolve` RPC for computed `import()`.
