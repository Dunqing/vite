# Vitest on svelte.dev with Rolldown's module runner

Measured 2026-12-03, about 14:20–14:27 UTC, in a Claude Code cloud container: 4 vCPU Intel Xeon @ 2.30GHz, 15 GB RAM, otherwise idle. Node v24.23.0, pnpm 12.23.0, Vitest 4.1.8. Every side runs on the same Rolldown build: rolldown/rolldown `cabdc773` + the two module runner commits (`prototypes/rolldown-module-runner`), release binding.

## Result

With Rolldown's module runner (N), module load per test file falls from 886 ms to 312 ms (−65%), and wall time from 7.88 s to 4.91 s (−38%). Both are beyond the A/A spread in 5 of 5 rounds. Test results are the same as the classic runner's: the same 3 svelte.dev tests fail on every side, because they fail in the repository at this commit.

N runs with payload source maps here: stack traces and code frames of a failing test are the same as with the classic runner. That was checked with an assertion in a test file and an error thrown in an imported module.

N is also faster than every other side, in every round:

- than our runner prefetch (P): −277 to −371 ms load per file, −1.58 to −2.31 s wall;
- than the bundled-chunks prototype (B): −169 to −263 ms per file, −1.41 to −2.08 s wall.

B still fails 3 more tests (`import.meta`, `vi.resetModules`); N fixes both.

| Side                            | Wall s mean (min–max) | Load ms/file | svelte.dev | repl | site-kit | svelte.dev tests failed |
| ------------------------------- | --------------------- | ------------ | ---------- | ---- | -------- | ----------------------- |
| C classic                       | 7.88 (7.56–8.34)      | 886          | 787        | 25   | 1226     | 3                       |
| C2 classic (A/A)                | 7.09 (6.58–7.57)      | 869          | 723        | 31   | 1260     | 3                       |
| P runner prefetch               | 6.75 (6.39–7.13)      | 619          | 492        | 25   | 927      | 3                       |
| B bundled chunks, Vite's runner | 6.67 (6.09–7.41)      | 535          | 419        | 22   | 808      | 6                       |
| **N Rolldown module runner**    | **4.91 (4.59–5.33)**  | **312**      | 263        | 14   | 448      | 3                       |

| Pair | Wall s per round (mean)                   | Load ms/file per round (mean)       |
| ---- | ----------------------------------------- | ----------------------------------- |
| C2−C | −0.69, −0.65, −0.93, −0.98, −0.72 (−0.79) | +15, −41, +39, −61, −41 (−18)       |
| P−C  | −0.84, −1.83, −1.44, −1.00, −0.56 (−1.13) | −223, −317, −317, −292, −186 (−267) |
| B−C  | −0.99, −2.12, −1.81, −0.88, −0.28 (−1.22) | −272, −426, −416, −350, −294 (−352) |
| N−C  | −2.63, −3.54, −3.76, −2.58, −2.35 (−2.97) | −515, −594, −619, −584, −557 (−574) |
| N−P  | −1.78, −1.71, −2.31, −1.58, −1.80         | −292, −277, −302, −292, −371        |
| N−B  | −1.64, −1.41, −1.95, −1.70, −2.08         | −243, −169, −203, −234, −263        |

**A/A offset.** C2 was faster than C in every round, by 0.65–0.98 s of wall time. That is an offset between two identical sides, not noise around zero, so wall differences smaller than about 1 s are not established. N's wall gain over C (2.35–3.76 s) exceeds it in every round.

**Earlier run.** A run 20 minutes earlier, without payload source maps (`runs-no-sourcemap/`), gave N 297 ms per file against C 851 ms. Separate runs; compare only within one table.

Test results were identical in every round on each side. Memory was not measured. Data: `runs/` (`summary.md`, `results.jsonl`, per-run logs and phases).

## How N works

**Server.** The project's `ssr` environment (Vitest's node environment) becomes a Vite bundled environment, so Vite wraps its plugins into a Rolldown dev engine. That engine gets `experimental.devMode: { lazy: true, moduleRunner: true }` (`scripts/runner-config.mjs`). Its entry `import()`s every test file, so each test file is a lazy boundary. Externals follow Vitest's defaults: `vitest`, Node builtins, and `node_modules` except Svelte packages.

**Worker.** `TestRunner.importFile` imports each test file through `ModuleRunner` (`rolldown/experimental/module-runner`), one runner per test file. `fetchPayload` is a new Vitest RPC that calls the engine's `compileEntry`: one payload for the file and its static graph, with its source map and output directory. `vi.resetModules()` also calls the runner's `reset()`. Setup files still go through Vitest's runner.

**Stack traces.** Vite's stack-trace interceptor, which Vitest already installs, gets a `retrieveSourceMap` handler that asks the runner (`getSourceMap`). The reporter's code-frame check also accepts project files that Rolldown transformed, because they are not in Vite's module graph.

**The Vitest patch.** `vitest-4.1.8-rolldown-module-runner.diff` has 6 hunks, applied with `scripts/patch-vitest4-rolldown-module-runner.mjs`, and is active only with `VITEST_ROLLDOWN_MODULE_RUNNER=1`.

**What N does not do, which classic does:**

- no `import.meta.env` / `import.meta.vitest`;
- no coverage hooks;
- no watch mode;
- `vi.mock` was not wired to the runner in this run (svelte.dev uses no mocks); it is now, see Mocks below.

## Setup

| Side  | Vite                                                                              | Vitest config               | Env                               |
| ----- | --------------------------------------------------------------------------------- | --------------------------- | --------------------------------- |
| C, C2 | Dunqing/vite main `b0fee68` + the per-chunk `ssrTransform` cache (affects only B) | the project's own           |                                   |
| P     | `b0fee68` + `435ab59`'s diff (runner prefetch)                                    | the project's own           |                                   |
| B     | as C                                                                              | `vitest.bundled.config.mjs` | `VITEST_ROLLDOWN_RUNTIME=1`       |
| N     | as C                                                                              | `vitest.runner.config.mjs`  | `VITEST_ROLLDOWN_MODULE_RUNNER=1` |

- **Shared build:** every Vite build's `rolldown` dependency is linked to the same Rolldown build. Classic was checked to pass with it.
- **Patches:** Vitest carries all four patches (static-imports, rolldown-runtime, module-runner, and this one) on every side. Each is active only for its side.
- **App:** sveltejs/svelte.dev `7fb7bc77f670eab419ca992eccc2b8d7b01138f6`, with the 3 projects' `vitest run` run one after another.
- **Order:** warm-up round r0 (discarded), then 5 rotated rounds. The fs module cache is off; the pool is forks.
- **Measures:** load per file = setup + collect (`scripts/phase.mjs`); wall = the sum of the 3 processes.

## Mocks (added after the run above)

**How it works.** The runner subclass in the Vitest patch (`scripts/vitest-rolldown-runner.js`) asks Vitest's own mocker. Rolldown's `ModuleRunner#beforeRun(ids)` is awaited after a graph's payload arrives and before its modules run. The subclass then resolves the queued mocks and builds the exports of every module about to run that has a mock:

- manual: Vitest's `callFunctionMock`;
- automock and autospy: `mockObject` over the actual module, from its factory run under another id;
- redirect: the `__mocks__` file, through the runner;
- bundled modules and externals alike.

`initModule` serves the mocks. `vi.importActual` and `vi.importMock` go through the runner. Vitest's mock hoisting works as is: the hoisted imports are `await import()`, which is a lazy boundary.

**Verified on `mock-fixture/`** (5 files, 7 tests at the time; 8 files and 13 tests now, see below): manual mocks of a bundled module, `node:fs` and a package (`marked`), a `__mocks__` redirect, `importOriginal`, automock, `vi.hoisted`, `vi.doMock` + `import()`, `vi.resetModules`, `vi.importActual`, and `vi.importMock`. 7/7 pass under the classic runner and under N; N without the mock wiring passed 1/7.

**Modules that do not resolve, and the `vi.mock` importer** (added 2026-12-09, Rolldown `feat/dev-module-runner` `a2d652a8`). `scripts/runner-config.mjs` adds three plugins to the ssr environment:

- `vitest-rolldown:unresolved-to-runtime` (`enforce: 'post'`): an import that nothing resolves becomes an external (a relative one with its absolute path), so a test can mock a module that does not exist, such as an app's virtual module. Rolldown's `ModuleRunner` records the failed load in `externalErrors` and throws it only if the module runs unmocked. `vitest-rolldown-runner.js` treats those ids as externals, so their mocks are found.
- `vitest-rolldown:throwing-package-imports-to-runtime` (`enforce: 'pre'`): Vite's resolver throws, instead of returning null, for a package import (`#x`) missing from the package's "imports" (nuxt's `#build/fetch`, imported by the original of a mocked module). The plugin asks the other resolvers with `this.resolve` and turns that error, or no result, into an external, which fails only if it runs unmocked. Other resolution errors still fail the build.
- `vitest-rolldown:absolute-mock-paths`: Vitest takes the importer of `vi.mock` from the stack before source maps apply, so inside a payload it is the payload file. The plugin rewrites string-literal relative paths of `vi.mock`, `vi.doMock`, `vi.unmock`, `vi.doUnmock`, `vi.importActual` and `vi.importMock` to absolute paths (`this.resolve`, magic-string), so the importer no longer matters. Other paths still go through the patch's fallback, which resolves them from the current test file. `magic-string` is installed in `/home/user/w/node_modules`.

The fixture has 6 tests for these (`unresolved.test.ts`, `helper.test.ts`, `pkg-imports/`): a mock of a module that does not resolve; an unmocked import that does not resolve still fails; a relative `vi.doMock` path in a helper module; a mocked module whose original imports a package import missing from "imports"; that import unmocked still fails; a package import in "imports" still resolves. 13/13 pass under classic and under N. Without the path rewrite, N fails the helper test; without the package-imports plugin, the `pkg-imports` file fails to build under N.

Known limit: an external keeps its specifier, and the runner loads it natively from the project root, not from its importer's package. A bare or `#` specifier that fails to resolve where it was written can therefore load another package's module of that name when it runs unmocked.

**svelte.dev re-check with these changes** (2026-12-09, `runs-fix-check/`, release binding of `a2d652a8`, sides C and N only, warm-up plus 5 rotated rounds). Test results are the same on both sides in every round: the same 3 svelte.dev tests fail as before. (`static/svelte-template.json` must be generated first with `node scripts/get_svelte_template.js` in apps/svelte.dev; without it, 6 playground-download tests fail on both sides.) Timing is not established by this run: it has no A/A side, and wall time followed each side's position in the round, not the side. N's load per file was below C's in all 5 rounds (−755 to −1041 ms), but the absolute numbers are about 2.5× those of the 12-03 run.

**Computed `import()` and `vi.spyOn`** (added 2026-12-09, Rolldown `feat/dev-module-runner` `7003419a`). The Vitest 4 patch adds a `rolldownRunnerResolve` RPC (the engine's `resolveDynamicImport`) and passes it to the runner as `transport.resolveDynamicImport`, so an `import()` with a specifier computed at runtime resolves from its importer through the ssr environment's plugins. Namespace exports are configurable, so `vi.spyOn(ns, 'fn')` works. The mock fixture still passes 10/10 under N and C. A scratch test file (not committed) with a computed relative `import()` of a `.ts` file and a `vi.spyOn` on a namespace passed under both N and C.

**CommonJS interop of externals** (2026-12-09). Classic Vitest loads an external through its evaluator, which unwraps a CommonJS module with `exports.__esModule` and `exports.default` (`deps.interopDefault`). Vite's module runner does no such interop, so Rolldown's runner does not either. The runner subclass overrides `importNative` to load an absolute external through Vitest's evaluator (`runExternalModule`), as classic does. `mock-fixture/src/cjs-interop.test.ts` (with a committed `fixtures/node_modules/cjs-interop`) checks it: 11/11 pass under N and C; without the override, N fails it (`mod.default is not a function`).

No mock-heavy suite has been benchmarked yet.

## Lazy evaluation (L)

`experimental.devMode.lazyEvaluation` with the module runner: a module whose static closure has no side effects, no CommonJS, no top-level await and no synthesized exports runs when one of its exports is first read. This is like vitest#12149, but with Rolldown's statement analysis.

Same harness, 2026-12-03, about 16:05–16:12 UTC, on the same Rolldown build plus `6da4dc46` (release binding). Sides: C, C2, P, N, and L (`ROLLDOWN_LAZY_EVALUATION=1`). Data: `runs-lazy-evaluation/`.

| Side                             | Wall s mean (min–max) | Load ms/file | svelte.dev tests failed |
| -------------------------------- | --------------------- | ------------ | ----------------------- |
| C classic                        | 7.38 (6.75–8.08)      | 842          | 3                       |
| C2 classic (A/A)                 | 6.82 (6.50–7.45)      | 833          | 3                       |
| P runner prefetch                | 6.38 (5.91–6.70)      | 608          | 3                       |
| N module runner                  | 5.57 (5.13–6.18)      | 318          | 3                       |
| L module runner, lazy evaluation | 5.04 (4.57–5.60)      | 331          | 3                       |

**L is not established as faster than N.**

- Load per file, L−N: +25, +63, −20, +3, −3 ms per round. That is within the A/A spread (−118 to +56).
- Wall, L−N: −1.16, +0.02, −0.83, −0.81, +0.15 s, mixed in sign.

**Why there is little to gain.** In the svelte.dev and site-kit payloads, 40 of 262 modules qualified. They are mostly small Svelte compiler helpers that run anyway. Most modules have side effects by Rolldown's conservative analysis, or import one that does. Externals load natively, so they are outside the question.

**N in this run.** N is again ahead of every other side, in every round: −429 to −671 ms load per file vs C, and −203 to −386 ms vs P.

Test results are the same on every side and in every round. L also passes the mock fixture (7/7).

## Pull protocol (Rolldown with pull-based HMR, 2026-12-10)

Rolldown main 8f03933d (v1.5.0) replaced `compileEntry`/`registerClient`/`notifyPayloadDelivered` with stateless pulls (`renderPatch(query)`, rolldown#11944). The module runner was ported to it on Dunqing/rolldown `wip/dev-module-runner-pull` (see `prototypes/rolldown-module-runner/rebased/`). The Vitest side for that Rolldown is in two new files; the files above stay for 5bf932d3 and patches 0001–0011.

- `scripts/patch-vitest4-rolldown-module-runner-pull.mjs` (inserts `scripts/vitest-rolldown-runner-pull.js`): server RPCs `rolldownRunnerPatch` (`renderPatch`), `rolldownRunnerEntry` (`renderModuleRunnerEntry`, the host-only path entry), `rolldownRunnerResolve` (`resolveDynamicImport`) and `rolldownRunnerOutDir` (the runner's `outDir` option, for payload source maps). No client id.
- Vite: vitejs/vite `rolldown-canary` (833c1f0), whose bundled dev speaks the pull protocol, built with `./node_modules/.bin/rolldown --config rolldown.config.ts` in packages/vite (`pnpm run build` cannot launch pnpm in cloud sessions) and with `packages/vite/node_modules/rolldown` linked to the Rolldown build.
- Mock fixture outside svelte.dev: `/home/user/w/fixture` = `mock-fixture/` plus `vitest@4.1.8`, `marked@15.0.12`, `magic-string@0.30.17` from npm, `node_modules/vite` linked to that Vite, Vitest patched with the pull script only, `/home/user/w/scripts` holding `runner-config.mjs` and the two pull files, and `/home/user/w/node_modules` linked to the fixture's.
- Result on `wip/dev-module-runner-pull` 819cced9 (debug binding): 9 files, 14 tests pass under N and under C. With a bad `ROLLDOWN_MODULE_RUNNER_PATH`, N fails all 9 files, so N ran through Rolldown's runner.
