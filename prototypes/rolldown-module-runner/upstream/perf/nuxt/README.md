# nuxt `unit`: classic vs #12149 `lazyImports` vs Rolldown's module runner, on Rolldown 5c4ad564

Measured 2026-12-10, 15:01–15:42 UTC by the container clock, on the same container and builds as
[../svelte.dev/](../svelte.dev/README.md) (4 vCPU Intel Xeon @ 2.30GHz, 15 GB RAM, otherwise idle; Node v24.22.3).

nuxt/nuxt `5616c735`, `vitest run --project unit --maxWorkers=4 --no-fsModuleCache`, restricted to the 306 files in
`../scripts/nuxt-timed-files.txt` (the same set as `bench-data/vitest-12149/nuxt/`). Warm-up r0 plus 5 rounds of C C2
V N, side order rotated by one each round. Every run passed 306 files and 4545 tests (8 skipped).

## Result

Rolldown's module runner (N) cuts module load per test file from 194 ms (C) to 161 ms (−17%). N−C is −28 to −39 ms
in every round, beyond the A/A spread (C2−C, −18 to +8). #12149's loader (V) gets 149 ms (−24%), also beyond A/A in
every round. N against V is not settled: N−V is +1 to +21 ms, beyond the A/A spread only in r5. No side's wall time
differs from classic beyond the A/A spread (C2−C, −5.1 to +1.2 s).

| Side                         | Wall s mean (min–max) | Load ms/file | Import ms/file | Fetch wait ms/file |
| ---------------------------- | --------------------- | ------------ | -------------- | ------------------ |
| C classic                    | 103.23 (99.33–107.33) | 194          | 110.1          | 58.7               |
| C2 classic (A/A)             | 100.77 (96.33–105.02) | 190          | 107.6          | 56.7               |
| V #12149 `lazyImports: true` | 99.86 (95.32–104.18)  | **149**      | 81.7           | 33.7               |
| N Rolldown module runner     | 103.25 (97.04–110.87) | 161          | 85.0           | 42.4               |

| Pair | Wall s per round (mean)                   | Load ms/file per round (mean) |
| ---- | ----------------------------------------- | ----------------------------- |
| C2−C | +0.05, −5.13, −4.83, +1.21, −3.60 (−2.46) | +8, −18, −1, +3, −15 (−5)     |
| V−C  | +0.15, −6.13, −5.87, −1.82, −3.15 (−3.36) | −31, −56, −45, −36, −59 (−46) |
| N−C  | +4.49, −4.41, −0.75, −2.78, +3.54 (+0.02) | −30, −39, −28, −34, −38 (−33) |
| N−V  | +4.34, +1.72, +5.12, −0.95, +6.69 (+3.38) | +1, +18, +17, +2, +21 (+12)   |

Wall time is dominated by test bodies here (~950 ms/file on every side), so module load moves it little. nuxt's unit
files load small graphs (194 ms/file on classic against 951 on svelte.dev). Memory was not measured.

## Builds and setup

As in `../svelte.dev/README.md` (Rolldown `5c4ad564` release binding, Vite `833c1f0`, Vitest #12149 `4e8041b` +
scripts-pull patch, runner config at `6c2de10f`). nuxt: `pnpm install --frozen-lockfile`; the 58 fixtures prepared
one at a time beforehand (`pnpm nuxt prepare` in each), because the project's globalSetup prepares all of them at once
and ran out of memory here. Sides: V `vitest.lazy.config.mts`, N `vitest.runner.config.mts` (the `unit` project's
`ssr` environment as a Rolldown dev engine in module runner mode, setup files as entries) with
`VITEST_ROLLDOWN_MODULE_RUNNER=1`. Scripts: `../scripts/rounds-nuxt.sh`, `common.sh`; summary by
`bench-data/vitest-12149/scripts/summ.mjs`. Data: `runs/` (`results.jsonl`, `summary.md`, per-run `phase.json`,
`logs.tar.gz`).

## Compared with the old protocol (labelled: not this code)

`bench-data/vitest-12149/nuxt/README.md` (Rolldown `1f268ae3`, Vite `b0fee68` + ssr-chunk-cache diff, a different
runner config) had N at 220 against C at 223 ms/file, no different from classic. Here N beats classic in every round.
Which change made the difference (the pull protocol, the Vite canary, or the runner config) was not isolated.
