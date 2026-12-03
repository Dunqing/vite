# Vitest on svelte.dev with a Rolldown-bundled test environment

Prototype: can Rolldown do the "bundler work" that vitest#12149 reimplements in JavaScript? Vitest's node test environment (`ssr`) is run as a Vite bundled environment (`isBundled: true`, Rolldown dev engine), with the test files as entries. Measured 2026-12-03, about 12:40–13:10 UTC, in a Claude Code cloud container: 4 vCPU Intel Xeon @ 2.30GHz, 15 GB RAM, otherwise idle. Node v24.23.0, pnpm 12.23.0, Rolldown 1.3.4.

## Result

With the bundled environment, module load per test file falls from 962 ms to 523 ms (−46%). It is below the A/A spread in 5 of 5 rounds, and wall time falls by 1.36 s, also beyond A/A in 5 of 5 rounds. In the same run, our runner prefetch (P) cuts load to 656 ms (−32%, 5/5 rounds), with the wall-time drop beyond A/A in 3 of 5 rounds. So bundling beats the prefetch by 85–204 ms per file, in every round. But only 2 of those 5 differences exceed the largest A/A load difference (124 ms), so the margin over the prefetch is suggestive, not established.

The bundled side is **not equivalent**: 3 more svelte.dev tests fail (6 instead of 3), because of two semantic gaps (below). It also needs two patches and hand-written externals. This is evidence that the approach is fast, not that it is ready.

| Side              | Wall s mean (min–max) | Load ms/file | svelte.dev | repl | site-kit | Tests failed (svelte.dev) |
| ----------------- | --------------------- | ------------ | ---------- | ---- | -------- | ------------------------- |
| C classic         | 8.62 (8.02–9.06)      | 962          | 802        | 31   | 1395     | 3                         |
| C2 classic (A/A)  | 8.19 (7.78–9.10)      | 987          | 774        | 27   | 1492     | 3                         |
| R bundled         | 7.26 (6.92–7.62)      | **523**      | 424        | 29   | 770      | **6**                     |
| P runner prefetch | 7.69 (6.90–8.02)      | 656          | 561        | 26   | 932      | 3                         |

| Pair | Wall s per round (mean)                   | Load ms/file per round (mean)       |
| ---- | ----------------------------------------- | ----------------------------------- |
| C2−C | −0.24, −0.87, −0.45, −0.65, +0.04 (−0.43) | +110, −124, +23, +55, +57 (+24)     |
| R−C  | −0.75, −1.83, −1.22, −1.57, −1.44 (−1.36) | −384, −434, −451, −535, −392 (−439) |
| P−C  | −0.11, −0.89, −0.25, −2.09, −1.29 (−0.92) | −181, −349, −257, −443, −301 (−306) |
| R−P  |                                           | −204, −85, −194, −92, −91           |

Test results were identical in every round on each side, and repl and site-kit pass everywhere (12 and 51 tests). An earlier 3-side run without P (`runs/3side`) gave R−C −335 ms/file, 5/5 rounds beyond A/A. Memory was not measured.

## What breaks, and what it took

**Semantic gaps** (the 3 extra failures):

- **`import.meta.url` and file paths point at the chunk** (`<root>/dummy-non-existing-folder/assets/x.js`), not at the source. `scripts/collapse-vercel-routes.test.ts` spawns `new URL('./collapse-vercel-routes.js', import.meta.url)` and gets "Cannot find module".
- **`vi.resetModules()` doesn't re-run bundled modules.** Rolldown's runtime registry keeps them executed. `vercel.test.ts` stubs `VERCEL_GIT_COMMIT_REF`, resets, and re-imports `./vercel.ts`, but gets the state from the first branch (2 tests).
- No `vi.mock` in this suite, so mocking (the largest gap) wasn't tested.

**Changes needed:**

1. **Vitest** (`vitest-4.1.8-rolldown-runtime.diff`, 3 edits): `VitestModuleRunner` passes `rolldownRuntime` to Vite's runner, and Vitest's evaluator passes `__rolldown_runtime__` to the module function. Without them, every bundled chunk throws `__rolldown_runtime__ is not defined`.
2. **Vite** (`vite-b0fee68-ssr-chunk-cache.diff`): cache the `ssrTransform` of each chunk. Vite re-runs `ssrTransform` on a chunk on every fetch, from every worker (the TODO for rolldown/rolldown#8376, `output.format = 'module-runner'`). Before the cache: site-kit took 12.9 s; profiling showed `ssrTransformScript` 5.4 s and source-map merging 2.2 s of main-thread CPU, with workers idle. After it: 5.8–7.5 s. The cache only touches the bundled path.
3. **Externals** (`scripts/bundled-config.mjs`) by hand, to match Vitest's defaults: `vitest`/`@vitest/*` (the worker's instance must be shared), Node builtins, and resolved `node_modules` files except Svelte packages. Bundling all of `node_modules` produced a 10.4 MB chunk and a 13 s run. Externalizing bare ids before resolution sent workspace and Svelte packages back to Vitest, which inlines them and asks the bundled environment for files that aren't in the bundle ("was not bundled").

Phases (`scripts/bundled-phases.mjs`, standalone Vite server, site-kit): Rolldown's initial build takes 0.24 s (0.6–1.1 s when `node_modules` were bundled), and fetching all 7 chunks takes 0.8 s.

## Setup

| Input               | Revision                                                                                          |
| ------------------- | ------------------------------------------------------------------------------------------------- |
| sveltejs/svelte.dev | `7fb7bc77f670eab419ca992eccc2b8d7b01138f6`                                                        |
| Vitest              | 4.1.8 (catalog `^4.1.8`), with the rolldown-runtime and static-imports patches on every side      |
| C, C2, R: Vite      | Dunqing/vite main `b0fee68` + the chunk-cache diff (affects only R's bundled path)                |
| P: Vite             | `b0fee68` + 435ab59's diff (`feat/module-runner-prefetch`, applied cleanly with `cherry-pick -n`) |

- **Sides:** R uses `vitest.bundled.config.mjs` in each project. It wraps the project's own config (`scripts/vitest.bundled.config.example.mjs`) and sets `VITEST_ROLLDOWN_RUNTIME=1`. C, C2 and P use the projects' own configs.
- **Patches and linking:** The static-imports patch (from `bench-data/vitest-prefetch`) only matters to P, because only P's runner reads `staticImports`. `scripts/rounds-bundled.sh` links the Vite build before each run and checks that `prefetchImports` is present only on P.
- **Order:** warm-up round r0 (discarded), then 5 rounds with rotated order. The fs module cache is off, and Vitest's default pool (forks) is used.
- **Measures:** load per file = setup + collect durations (`scripts/phase.mjs`); wall = the sum of the 3 `vitest run` processes.
- **Data:** `runs/4side/`, summarized by `node scripts/summ-bundled.mjs runs/4side`.
- **Not comparable across runs:** the earlier prefetch results (`bench-data/vitest-prefetch`, Vite 7ef42b1) are a different run on a different machine state.
