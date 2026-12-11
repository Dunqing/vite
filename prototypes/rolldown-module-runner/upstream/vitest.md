<!--
Draft material for vitest-dev/vitest. Not posted. Venue: issue (feature request) first, recommended; the user decides.
Vitest's AI_POLICY.md requires issues and PR descriptions in the contributor's own voice. This file is an outline of
points and data to write up, not text to paste. Issue template: feature_request.yml (problem, suggested solution,
alternative, additional context).
-->

# Vitest: run test files through Rolldown's module runner

## Problem (template: "Clear and concise description of the problem")

- Vitest's classic runner fetches and links one module per request; on suites with large graphs, module load
  dominates. #12149 (`experimental.lazyImports`) fetches a graph per test file but still transforms through Vite's
  plugin pipeline and links in JavaScript.
- With Vite's bundled dev (Rolldown dev engine), the transform, resolution and linking already happen in Rolldown.
  A runner that pulls one payload per graph from that engine skips the per-module round trips.
- Numbers: see "Results" below (svelte.dev and nuxt: classic Vitest, a repeat classic run, Vitest #12149
  `lazyImports`, the Rolldown module runner).

## Suggested solution

An opt-in mode where the node (`ssr`) environment is a Vite bundled environment and test files import through
`rolldown/experimental/module-runner` (Rolldown proposal: `rolldown.md`). What changes on the Vitest side, as
prototyped in `bench-data/vitest-compat/scripts-pull/` (a patch on Vitest's built dist, active only with
`VITEST_ROLLDOWN_MODULE_RUNNER=1`):

1. Server RPCs in `createMethodsRPC`: `rolldownRunnerPatch` → `DevEngine.renderPatch`, `rolldownRunnerEntry` →
   `renderModuleRunnerEntry` (adds a test file to the graph on its first import), `rolldownRunnerResolve` → `resolveDynamicImport`, `rolldownRunnerOutDir`. No client id;
   the server keeps no state per worker.
2. `TestRunner.importFile`: a file of the bundled environment goes through one `ModuleRunner` per test file. Setup
   files run in their test file's runner, so they share module instances. Other environments stay classic.
3. `vi.resetModules()` also calls the runner's `reset()`.
4. Stack traces: Vite's interceptor maps payload positions with the runner's source maps (`getSourceMap`); the
   reporter's code frame accepts files Rolldown transformed (they are not in Vite's module graph).
5. Mocks through Vitest's own mocker (`VitestRolldownRunner`, a `ModuleRunner` subclass): `beforeRun` resolves
   queued mocks and builds mocked exports before a graph runs, `initModule`/`loadExports` serve them;
   `vi.importActual` uses the original factory; `vi.mock`'s importer comes from a stack frame mapped through the
   payload source map. Mock fixes D, G, B, C, E+F, A, I from `pull-fix5/MOCK-PLAN.md` are all Vitest-side.
6. Config: the runner entry is empty, since Rolldown adds each test file on its first import (the old entry that
   `import()`s every test file, `__mocks__` file and `vi.importActual`/`vi.importMock` target is still behind
   `ROLLDOWN_ENTRY_ALL_TESTS=1`, and no suite needs it); mocks of externals are resolved per registry key, so two
   copies of one package can be mocked apart; externals follow classic `shouldExternalize` (`deps.moduleDirectories`, `server.deps.inline/external`,
   Vite `noExternal`/`external`); two resolver plugins leave unresolvable ids (virtual modules a test mocks) to the
   runtime.
7. Runner options Vitest turns on for drop-in compatibility: `commonJsGlobalsInEsm` and
   `uninitializedExportsAsUndefined`; `import.meta.vitest` for the test file;
   `import.meta.resolve` through Vite's `createNodeImportMeta`.
   `uninitializedExportsAsUndefined` is a temporary shim for Vite's try/catch around SSR export getters
   (vitejs/vite#19959, added for Vitest users after #18983, with "We'll revisit whether we should remove `try/catch`").
   Later proposal (the user's, not in this issue's ask): remove that fallback in Vite, then the runner option; see
   `vite-tdz.md`.
   Top-level `this` is `undefined` in the runner, as in native ESM, where classic Vitest gives `globalThis`; no option
   copies classic here (the prototype harness still turns on one that the Rolldown branch has, but it is not proposed).

As a real Vitest change, items 1–4 and 7 are small; 5 is the bulk (the harness subclass is ~400 lines) and today
depends on runtime internals (`moduleCache`, `lazyRequests`, `factories`). See "Before a Vitest PR" below.

## Results

Measured on Rolldown `e5bb04d4` (release binding), Vite `rolldown-canary` `833c1f0`, Vitest #12149 `4e8041b` + the
scripts-pull patch with an empty runner entry; warm-up + 5 rotated rounds. The current Rolldown commit, `ea1598b8`,
adds only a lock-free read of the bundler options and measured within noise of `e5bb04d4` in the same rounds. Load =
setup + collect per test file. Details: `perf/render-reuse/README.md`.

| Suite                 | Classic Vitest | Classic Vitest, repeat run (noise check) | Vitest #12149 lazyImports | Rolldown module runner |
| --------------------- | -------------- | ---------------------------------------- | ------------------------- | ---------------------- |
| svelte.dev (8 files)  | 1114 ms        | 1116 ms                                  | 846 ms                    | **481 ms**             |
| nuxt unit (306 files) | 215 ms         | 212 ms                                   | **167 ms**                | 178 ms                 |

Per round, runner minus classic: svelte.dev −559 to −715 ms/file, nuxt −24 to −61 ms/file. Repeat run minus classic
(noise): svelte.dev −73 to +56, nuxt −7 to +2.

- svelte.dev: the runner beats `lazyImports` in every round (−306 to −427 ms/file). Wall: classic 10.48 s,
  `lazyImports` 9.03 s, runner 7.54 s.
- nuxt: the runner is 36 ms/file faster than classic and 12 ms/file slower than `lazyImports` (+6 to +17 every round,
  beyond the noise). Wall time is level on all sides. The main process (Vite server plus Rolldown's dev engine) peaks
  ~70 MB higher under the runner (857 MB vs 780 classic, 788 `lazyImports`); the render cache accounts for ~38.5 MB by
  its own estimate.
- Why nuxt trails `lazyImports`: the remaining server cost per file is first-visit scans (~22 ms, mostly Vite plugin
  transforms) run under Rolldown's engine-wide lock (held ~29 ms, waited on 5–9 ms per file). Rendering is ~5 ms;
  the render cache already serves 93.6% of factories. Letting pulls skip waiting on a scan is a Rolldown lock redesign,
  sized at 3–7 ms per file and not built (`perf/render-reuse/LOCK-DESIGN.md`).
- Point to make in your own words: the gain scales with graph size per test file; nuxt's files are small.

An earlier run on Rolldown `5c4ad564` with the all-test-files entry (`perf/svelte.dev/`, `perf/nuxt/`) ranked the
sides the same; machine speed differed, so its numbers don't mix with these.

Compatibility (Rolldown `e5bb04d4`, empty entry, release binding; Vitest `test/unit`, Vite unit, vuejs/core; files
failing under the runner that pass on classic): 97 at the first sweep → 9 now, none of them mocks
(`bench-data/vitest-compat/pull-entry/`). Those 9 were measured with the harness turning on top-level
`this` = `globalThis`; without it, Vitest's `test/unit/test/top-level-this.test.ts` fails too (10). Mock fixture:
10 files / 15 tests pass under the runner and classic.

## Alternative

- #12149 `lazyImports`: same goal, stays on Vite's per-module transform. It has the lowest load per file on nuxt here
  too; in the earlier full-suite check on older builds it failed 20 nuxt files that classic passes (not rechecked on
  these builds; the timed set leaves them out).
- Vite runner prefetch (vitejs/vite#24373): keeps the classic runner and overlaps fetches; complementary, needs no
  bundled dev.
- Vite's own bundled SSR runner (`isBundled: true` on the node environment): stays on Vite's `ModuleRunner`, but
  every test file must be in `rolldownOptions.input` and built before the first test, and mocks would see chunks, not
  modules (from reading Vite main `a94217f5` and `rolldown-canary` `833c1f0`, not tried). Not timed. See `VITE-RUNNER-COMPARISON.md`.
- Open design question (where the runner lives): the mock layer could subclass Vite's `ModuleRunner` instead of
  Rolldown's, if Rolldown moves the neutral runner parts into `DevRuntime` and Vite exposes the runtime's module
  hooks. That drops the second runner class; the reliance on registry internals stays until a public replace API
  exists. See `DEVRUNTIME-OPTION.md`.

## Known gaps

- 9 files fail under the runner only: bundled-dev plugin pipeline (import-client `__DEFINES__`, imports `?url`/`@vite/client`,
  web-worker-mock, web-worker-node, Vite worker.spec), CJS interop that probes classic internals (interop, module,
  inlined), `Function#toString` indentation (Vite import.spec).
- Top-level `this` is `undefined`, as in native ESM: Vitest's `top-level-this.test.ts` (1 test, which asserts
  classic's `globalThis`) fails. It was the only file in the three suites that needed classic's behavior.
- Mock limitations (MOCK-PLAN.md): concurrent `import()`s during a mock swap; an original set aside during pending TLA;
  a swap interrupted by `vi.resetModules()`; self-import detection approximates the call-stack check; `vi.importActual`
  of a bare external loads a second copy.
- Not done: coverage hooks, watch mode re-runs, browser mode, `import.meta.env` beyond what Vite's define gives.
- Rolldown open items that Vitest users would hit: TLA in a first-run factory; a computed `import()` skips the
  registry (and mocks) without `resolveDynamicImport`; a test file added on demand may stop getting updates after a
  full rebuild (matters for watch mode); `import.meta.resolve` goes through Vite's `createNodeImportMeta` because
  Rolldown's uses CommonJS resolution.

## Before a Vitest PR

- Rolldown should expose the module replacement Vitest's mocker needs (see README.md, deferred APIs), so Vitest does
  not depend on runtime internals.
- Vitest would own the external rule (in the harness's `runner-config.mjs` today); entry generation is no longer
  needed.
