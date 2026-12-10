# svelte.dev: classic vs #12149 `lazyImports` vs Rolldown's module runner, on Rolldown 5c4ad564

Measured 2026-12-10, 14:51–14:55 UTC by the container clock, in a Claude Code cloud container: 4 vCPU Intel Xeon @
2.30GHz, 15 GB RAM, otherwise idle. Node v24.22.3.

## Result

Rolldown's module runner (N) cuts module load per test file from 951 ms (classic, C) to 392 ms (−59%). N−C is −440 to
−609 ms per file in every round, beyond the A/A spread (C2−C, −126 to +70). #12149's loader (V) gets 746 ms (−22%),
and N is faster than V in every round (−249 to −435 ms per file). Wall time: N−C is −2.02 to −2.40 s per round, beyond
the A/A spread (C2−C, −1.52 to −0.10 s) in every round; V−C is not.

| Side                         | Wall s mean (min–max) | Load ms/file | Import ms/file | Fetch wait ms/file |
| ---------------------------- | --------------------- | ------------ | -------------- | ------------------ |
| C classic                    | 8.53 (8.11–9.14)      | 951          | 301            | 650                |
| C2 classic (A/A)             | 7.85 (6.99–8.63)      | 912          | 293            | 619                |
| V #12149 `lazyImports: true` | 7.55 (6.96–7.94)      | 746          | 244            | 502                |
| **N Rolldown module runner** | **6.33 (5.97–7.12)**  | **392**      | 305            | 87                 |

| Pair | Wall s per round (mean)                   | Load ms/file per round (mean)       | Fetch wait ms/file per round (mean) |
| ---- | ----------------------------------------- | ----------------------------------- | ----------------------------------- |
| C2−C | −0.41, −0.10, −0.26, −1.52, −1.12 (−0.68) | +67, −99, +70, −107, −126 (−39)     | +52, −80, +44, −79, −91 (−31)       |
| V−C  | −0.25, −0.79, −0.62, −2.05, −1.15 (−0.97) | −58, −240, −126, −360, −240 (−205)  | −33, −179, −96, −265, −169 (−148)   |
| N−C  | −2.07, −2.37, −2.40, −2.02, −2.14 (−2.20) | −440, −593, −561, −609, −593 (−559) | −488, −609, −561, −575, −582 (−563) |
| N−V  | −1.82, −1.57, −1.78, +0.03, −0.99 (−1.23) | −382, −353, −435, −249, −353 (−354) | −455, −430, −465, −311, −413 (−415) |

Test results were identical on every side in every round: 8 timed files, 93 tests passed. Memory was not measured.

Phases (`phase.mjs`): load = setup + collect; fetch wait = Vitest's `durations.fetch` (for N, the payload pulls:
`renderModuleRunnerEntry` / `renderPatch`); import = load − fetch wait.

## Builds (every side)

- Rolldown: Dunqing/rolldown `feat/dev-module-runner` `5c4ad564` (13 commits on rolldown/rolldown `8f03933d`), release
  binding (`build-binding.ts --release`), linked into Vite.
- Vite: vitejs/vite `rolldown-canary` `833c1f0`, built with `rolldown --config rolldown.config.ts`.
- Vitest: vitest-dev/vitest#12149 head `4e8041b` (5.2.0-beta.1), `pnpm build`, patched with
  `bench-data/vitest-compat/scripts-pull/patch-vitest5-rolldown-module-runner-pull.mjs` (active only with
  `VITEST_ROLLDOWN_MODULE_RUNNER=1`); runner config `scripts-pull/runner-config.mjs` at `6c2de10f` (externals decided with
  es-module-lexer, as Vitest's `isValidNodeImport`).
- App: sveltejs/svelte.dev `7fb7bc77`, `pnpm install --frozen-lockfile` with pnpm 12.23.0, `static/svelte-template.json`
  generated. The app's Vite and Vitest are symlinks to the builds above (`../scripts/link.sh`).
- Sides: C, C2 the project's config; V `vitest.lazy.config.mjs` (`experimental.lazyImports: true`); N
  `vitest.runner.config.mjs` (`runner(base, root)` from runner-config.mjs) with `VITEST_ROLLDOWN_MODULE_RUNNER=1`. No
  lazy evaluation.
- Order: warm-up r0 (discarded), then 5 rounds of C C2 V N rotated by one each round; the 3 projects one after
  another, `vitest run --no-fsModuleCache <timed files>`. Scripts: `../scripts/` (`rounds-svelte.sh`, `common.sh`),
  summary by `bench-data/vitest-12149/scripts/summ-svelte.mjs`. Data: `runs/`.
- A check run with `ROLLDOWN_MODULE_RUNNER_PATH=/nonexistent.mjs` failed every site-kit file under N, so N ran through
  Rolldown's runner.

## Before the external-rule fix

`../svelte-pre-lexer/` is the same run on the same builds, before `6c2de10f`: the harness's line regex took
`typescript.js` (CommonJS) for ESM and bundled it, so one test file pulled an 8.4 MB payload and evaluated it in
~0.6 s. N was then no faster than C (959 vs 941 ms/file). With Vitest's own check, TypeScript stays external, as in
the classic runner.

## Compared with the old protocol (labelled: not this code)

On Rolldown `1f268ae3` (the series before the pull-protocol port) and Vite `b0fee68` + ssr-chunk-cache diff,
`bench-data/vitest-12149/svelte.dev/README.md` measured N 447 vs C 1008 ms/file. That harness externalized every
`.js` file in node_modules. Different builds and run: do not subtract across the two tables.
