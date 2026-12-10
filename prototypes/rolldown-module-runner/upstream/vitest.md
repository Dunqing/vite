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
- Numbers: see "Results" below (svelte.dev and nuxt, C/C2/V/N).

## Suggested solution

An opt-in mode where the node (`ssr`) environment is a Vite bundled environment and test files import through
`rolldown/experimental/module-runner` (Rolldown proposal: `rolldown.md`). What changes on the Vitest side, as
prototyped in `bench-data/vitest-compat/scripts-pull/` (a patch on Vitest's built dist, active only with
`VITEST_ROLLDOWN_MODULE_RUNNER=1`):

1. Server RPCs in `createMethodsRPC`: `rolldownRunnerPatch` → `DevEngine.renderPatch`, `rolldownRunnerEntry` →
   `renderModuleRunnerEntry`, `rolldownRunnerResolve` → `resolveDynamicImport`, `rolldownRunnerOutDir`. No client id;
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
6. Config: the entry `import()`s every test file, `__mocks__` file and relative `vi.importActual`/`vi.importMock`
   target; externals follow classic `shouldExternalize` (`deps.moduleDirectories`, `server.deps.inline/external`,
   Vite `noExternal`/`external`); two resolver plugins leave unresolvable ids (virtual modules a test mocks) to the
   runtime.
7. Runner options Vitest turns on for drop-in compatibility: `commonJsGlobalsInEsm`,
   `uninitializedExportsAsUndefined`, `globalThisAsTopLevelThis`; `import.meta.vitest` for the test file;
   `import.meta.resolve` through Vite's `createNodeImportMeta`.
   `uninitializedExportsAsUndefined` is a temporary shim for Vite's try/catch around SSR export getters
   (vitejs/vite#19959, added for Vitest users after #18983, with "We'll revisit whether we should remove `try/catch`").
   Later proposal (the user's, not in this issue's ask): remove that fallback in Vite, then the runner option; see
   `vite-tdz.md`.

As a real Vitest change, items 1–4 and 7 are small; 5 is the bulk (the harness subclass is ~400 lines) and today
depends on runtime internals (`moduleCache`, `lazyRequests`, `factories`). See "Before a Vitest PR" below.

## Results

Measured on Rolldown `5c4ad564` (release binding), Vite `rolldown-canary` `833c1f0`, Vitest #12149 `4e8041b` +
the scripts-pull patch; warm-up + 5 rotated rounds; C2 is classic again (A/A). Load = setup + collect per test file.
Details: `perf/svelte.dev/README.md`, `perf/nuxt/README.md`.

| Suite                 | C classic | C2 (A/A) | V `lazyImports` | N Rolldown runner | N−C per round   | A/A per round |
| --------------------- | --------- | -------- | --------------- | ----------------- | --------------- | ------------- |
| svelte.dev (8 files)  | 951 ms    | 912 ms   | 746 ms          | 392 ms            | −440 to −609 ms | −126 to +70   |
| nuxt unit (306 files) | 194 ms    | 190 ms   | 149 ms          | 161 ms            | −28 to −39 ms   | −18 to +8     |

- svelte.dev wall: C 8.53 s, N 6.33 s (N−C −2.0 to −2.4 s every round). nuxt wall: no side beyond A/A.
- N vs V: N faster on svelte.dev in every round (−249 to −435 ms/file); on nuxt V is ahead by +1 to +21 ms/file, beyond
  A/A only in one round.
- Point to make in your own words: the gain scales with graph size per test file; nuxt's files are small.

Compatibility (same builds, release binding; Vitest `test/unit`, Vite unit, vuejs/core; files failing under N that pass
on classic): 97 at the first sweep → 9 now, none of them mocks. Mock fixture: 10 files / 15 tests pass under N and
classic.

## Alternative

- #12149 `lazyImports`: same goal, stays on Vite's per-module transform. It has the lowest load per file on nuxt here
  too; in the earlier full-suite check on older builds it failed 20 nuxt files that classic passes (not rechecked on
  these builds; the timed set leaves them out).
- Vite runner prefetch (vitejs/vite#24373): keeps the classic runner and overlaps fetches; complementary, needs no
  bundled dev.

## Known gaps

- 9 files fail under N only: bundled-dev plugin pipeline (import-client `__DEFINES__`, imports `?url`/`@vite/client`,
  web-worker-mock, web-worker-node, Vite worker.spec), CJS interop that probes classic internals (interop, module,
  inlined), `Function#toString` indentation (Vite import.spec).
- Mock limitations (MOCK-PLAN.md): concurrent `import()`s during a mock swap; an original set aside during pending TLA;
  a swap interrupted by `vi.resetModules()`; self-import detection approximates the call-stack check; `vi.importActual`
  of a bare external loads a second copy.
- Not done: coverage hooks, watch mode re-runs, browser mode, `import.meta.env` beyond what Vite's define gives.
- Rolldown open items that Vitest users would hit: externals keyed by bare id (first importer wins), TLA in a
  first-run factory, entry must list every test file.

## Before a Vitest PR

- Rolldown should expose the module replacement Vitest's mocker needs (see README.md, deferred APIs), so Vitest does
  not depend on runtime internals.
- Vitest would own the entry generation and the external rule; both are in the harness's `runner-config.mjs` today.
