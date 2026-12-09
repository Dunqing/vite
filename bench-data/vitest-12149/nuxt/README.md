# nuxt `unit`: Vitest #12149 (`lazyImports`) vs classic, runner prefetch and Rolldown's module runner

Measured 2026-12-09, about 15:37–16:38 UTC by the container clock, on the same container as svelte.dev (4 vCPU Intel
Xeon @ 2.10GHz, 15 GB RAM, otherwise idle; Node v24.22.3, pnpm 12.23.0).

nuxt/nuxt `5616c735`, `vitest run --project unit --maxWorkers=4 --no-fsModuleCache`, restricted to the 306 files in
[timed-files.txt](timed-files.txt). Warm-up `r0` plus 5 rounds of C C2 V P N, side order rotated by one each round.
Every timed run passed 306 files / 4545 tests (8 skipped).

## Builds

All sides run Vitest #12149 head `4e8041b` (5.2.0-beta.1), replacing the app's Vitest 5.1.2.

- C, C2: classic runner on Vite M (`b0fee68` + ssr-chunk-cache diff).
- V: same as C, plus `experimental.lazyImports: true` via `scripts/vitest.lazy.config.mts`.
- P: Vite `b0fee68` + `435ab59` diff (runner prefetch), plus `scripts/patch-vitest-static-imports.mjs`.
- N: Vite M with its rolldown linked to Dunqing/rolldown `1f268ae3` (release binding), plus
  `scripts/patch-vitest5-rolldown-module-runner.mjs` and `scripts/vitest.runner.config.mts`.

`scripts/rounds-nuxt.sh` checks every package realpath, the rolldown link and the prefetch marker before each run.

## Result

V has the lowest load per file: 178 ms against classic's 223 (−20%). Its gain over classic is beyond the A/A spread in 4
of 5 rounds. P comes second at 193 ms (−13%), beyond A/A in 2 of 5 rounds. N, at 220 ms, is no different from classic,
the reverse of svelte.dev, where N was fastest. V against P is not settled: V is behind in 2 rounds and ahead in 3. No
side's wall time differs from classic beyond the A/A spread.

| Side                       | Wall s mean (min–max)  | Load ms/file | Import ms/file | Fetch wait ms/file |
| -------------------------- | ---------------------- | ------------ | -------------- | ------------------ |
| C classic                  | 123.44 (116.12–130.91) | 223          | 127.5          | 64.3               |
| C2 classic (A/A)           | 126.93 (112.71–158.38) | 230          | 132.8          | 65.2               |
| **V #12149 `lazyImports`** | 119.68 (106.65–140.95) | **178**      | 101.4          | **39.1**           |
| P runner prefetch          | 119.79 (108.68–131.84) | 193          | **70.0**       | 93.5               |
| N Rolldown module runner   | 128.45 (118.50–138.66) | 220          | 108.9          | 75.3               |

Per-round pairs, rounds r1–r5 (mean):

| Pair | Wall s per round                             | Load ms/file per round       | Fetch wait ms/file per round  |
| ---- | -------------------------------------------- | ---------------------------- | ----------------------------- |
| C2−C | −5.90, +41.30, +2.19, −13.03, −7.09 (+3.49)  | −23, +64, +16, −9, −12 (+7)  | −7, +15, +4, −7, −1 (+1)      |
| V−C  | −9.34, +23.87, −9.47, −9.58, −14.26 (−3.76)  | −68, +0, −60, −36, −59 (−45) | −29, −15, −29, −26, −27 (−25) |
| P−C  | −22.23, +14.76, −3.12, −3.37, −4.30 (−3.65)  | −79, −5, −36, −11, −19 (−30) | +12, +40, +21, +35, +38 (+29) |
| N−C  | −3.58, +14.90, +2.39, +12.92, −1.60 (+5.01)  | −19, +6, −14, +23, −11 (−3)  | +10, +16, +4, +16, +9 (+11)   |
| V−P  | +12.89, +9.11, −6.35, −6.21, −9.96 (−0.10)   | +11, +5, −23, −26, −40 (−15) | −41, −55, −51, −61, −64 (−54) |
| N−V  | +5.76, −8.97, +11.86, +22.50, +12.66 (+8.76) | +50, +6, +46, +59, +48 (+42) | +39, +31, +33, +42, +36 (+36) |
| N−P  | +18.66, +0.14, +5.51, +16.29, +2.70 (+8.66)  | +60, +11, +23, +33, +8 (+27) | −2, −24, −18, −19, −28 (−18)  |

**A/A.** For load per file, C2−C ranges from −23 to +64 ms. Round r2 is noisy for every side; C2 also ran 41 s longer
than C there. Outside r2, C2−C stays within ±23 ms, and that is the threshold used below.

- **Load:**
  - V−C is beyond ±23 ms in r1, r3, r4 and r5.
  - P−C is beyond it in r1 and r3.
  - N−C is beyond it in no round.
  - N−V is +46 to +59 ms in 4 rounds, so V beats N.
  - N−P is beyond +23 ms in r1 and r4, and equals 23 in r3.
  - V−P is −23 to −40 ms in r3–r5 but +11 and +5 in r1–r2.
- **Fetch wait:** C2−C stays within ±15 ms. Two pairs are beyond that in every round:
  - V−C: V waits less than classic in every round, and less than P (V−P).
  - P−C: P waits more than classic. Its prefetch moves work out of import (70 ms/file) into fetch wait.
- **Wall:** C2−C ranges from −13 to +41 s, which covers every other pair's differences.

Raw data is in [runs/](runs/). That folder holds per-run `phase.json` (per-file phases) and `stats.json`, as well as
`logs.tar.gz`, `rounds.log`, and `summary.md` (output of `scripts/summ.mjs`). Phases follow `scripts/phase.mjs`:

- load = setup + collect
- fetch wait = setup and collect fetch durations
- import = load − fetch wait

## Full suite, one run per side

See [CHECKPOINT.md](CHECKPOINT.md). C, C2, P and N give the same results: 326 files passed and 1 skipped; 4900 tests
passed and 10 skipped. V has 20 failed files and 71 failed tests that pass on classic; they were not fixed.

## Excluded from the timed set (21 files)

- 16 files import aliased test mocks (`test/mocks/nuxt-config.ts`, `test/mocks/paths.ts`) for named exports the mocks
  don't define. Classic gives `undefined`. #12149's linker throws a `SyntaxError`, as native ESM does.
- `nuxt-link-ssr` and `pages`: V resolves vue-router with the `import` condition and loads `dist/vue-router.js` instead
  of `vue-router.node.mjs`. That build reads the undefined compile-time flag `__VUE_OPTIONS_API__`.
- `auto-imports`: the `vue` namespace gains an extra `default` key under V.
- `kit/module`: a CommonJS module that sets `__esModule` and `exports.default` is not unwrapped.
- `vapor-slot`: skipped on every side.

## Open items

- **Memory:** not measured.
- **N on nuxt:** N doesn't beat classic here, though it is fastest on svelte.dev. The cause was not investigated.
  nuxt's unit files load small graphs, 223 ms per file on classic against 1008 on svelte.dev.
- **N's fetch wait:** counting N's payload fetch as fetch wait is a new harness change (`vitest-rolldown-runner.js`).
  Load per file does not depend on it.
- **V's 4 failure causes:** listed above, left unfixed. The timed set leaves out the 20 files V can't run.
