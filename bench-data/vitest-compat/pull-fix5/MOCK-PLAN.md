# The 12 mock failures under N: plan (sized, not built)

Vitest `test/unit`, the files that fail under N only after Rolldown `5c4ad564` and scripts-pull `551d811`. All 12
reproduced and diagnosed. Each cause was checked with a throwaway prototype, `mock-prototype/fix-d.mjs`: a
`ModuleRunner` wrapper loaded through `ROLLDOWN_MODULE_RUNNER_PATH` that patches the harness's runner subclass, run with
`mock-prototype/run2.sh` (`RMR_PATH=<fix-d.mjs>`). In one full vitest-unit run under N with it, 11 of the 12 pass and no
other file newly fails; `factory.test.ts` keeps 2 failing tests (mechanism I). The prototype is evidence of each cause,
not the fix to land.

**Every fix belongs on the Vitest side** (`scripts-pull/vitest-rolldown-runner5-pull.js`, one plugin in
`runner-config.mjs`). No failure needs a Rolldown change. An optional Rolldown API (below) would make the harness less
dependent on runtime internals.

| #   | mechanism                                      | files                                                                                              | cause                                                                                                                                                                                                                                                                                     | fix                                                                                                                                                                                         | cost    |
| --- | ---------------------------------------------- | -------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------- |
| A   | mock lifecycle after a module is cached        | do-mock (3 tests), do-mock-reset-modules (direct), unmock-import (2), retry-dynamic-import         | Mocks are checked only when a module first runs (`beforeRun` of `modulesToRun`). Later, `requestLazy` hits `moduleCache` and its `lazyRequests` memo, so a later `doMock` / `doUnmock` / re-mock is ignored. Classic checks on every request. A factory that throws must not be memoized. | Remember which mock was served per id; on each `import()` / `importExternal` swap the cache entry to the mock or back to the stashed original and clear the memo; evict on a factory throw. | 0.5–1 d |
| B   | plugin-virtual ids mapped to files             | do-mock-reset-modules (indirect), mocked, mocking/virtual (`__mocks__`)                            | `fileOf('virtual-module')` gives `<root>/virtual-module`; the mocker's key is `virtual-module`. A stable id cannot tell a virtual module from a root-relative file.                                                                                                                       | Map back to the raw id when no such file exists (prototype: `existsSync`).                                                                                                                  | 1–2 h   |
| C   | bare-specifier externals                       | mocking/self-importing                                                                             | `/^@vitest\//` is externalized unresolved, so the runner id is `@vitest/test-fn` while the mocker key is the resolved `node_modules` path.                                                                                                                                                | Resolve with `mocker.resolveId` in `beforeRun`, or narrow the external rule.                                                                                                                | 1–2 h   |
| D   | wrong cache key for factory results            | do-mock (second `doMock`)                                                                          | `createMock` and `importMock` call `callFunctionMock(file, file)` instead of `(file, getMockPath(file))`, so the mocker never clears the cached result and the first factory's result sticks.                                                                                             | Pass the mock path.                                                                                                                                                                         | 15 min  |
| E   | automock inside a cycle                        | mocked-circular, mocked-import-circular, mocking/circular-mocks (default-export cycle)             | The actual module's graph re-enters the mocked id before `mocked` is set, so the original registers under the id.                                                                                                                                                                         | Register the empty mock object before running the actual, then fill it (`mockObject(actual, exports)`), like classic's partial `mockedExports`.                                             | 1–2 h   |
| F   | self-import from a factory or `__mocks__` file | mocking/self-importing, mocking/circular-mocks (`importActual`), mocking/factory (extended logger) | An import of the module whose manual or redirect mock is being created must get the actual module without registering it under the id. Today the original lands in `moduleCache` or the lazy memo.                                                                                        | While `creating` and not yet `mocked`, serve the actual from `initModule` / `loadExports` without registering it, and drop the lazy memo.                                                   | 2–4 h   |
| G   | CommonJS actual not in ESM shape               | mocking/external                                                                                   | The automock is built from raw `module.exports` (a function), so it has no `default`.                                                                                                                                                                                                     | `__toESM(actual, 1)` when the `?vitest_actual` registration is CommonJS.                                                                                                                    | 30 min  |
| I   | error text shows absolute paths                | mocking/factory (2)                                                                                | The `absolute-mock-paths` plugin rewrites `vi.mock` specifiers, so Vitest's messages name absolute paths.                                                                                                                                                                                 | Needs a decision (below).                                                                                                                                                                   | 2–4 h   |

**Order:** D, G, B, C (small, independent); then E and F together (both use the `creating` / `mocked` state); then A
(largest, on top of D); I after its decision. About 1.5–2.5 days with tests.

## Decisions and risks

- **I, mock paths.** Either drop the plugin and rely on the `resolveId` importer remap the harness already has (right
  only for `vi.mock` in the test file itself: a relative `vi.mock` in a setup file or helper would resolve from the wrong
  directory), or map Vitest's stack frame through the payload's source map (right everywhere, 2–4 h).
- **A, which modules see a new mock.** Classic gives a new mock to every new request. The prototype covers `import()`
  and `importExternal`; a module that first runs after `doMock` and statically imports an already-cached dependency still
  gets the original. Covering it means `beforeRun` walking the whole static graph, cached modules included, per import.
  Modules that already ran keep their binding, as in classic.
- **One id per module (A, E, F).** Rolldown's registry holds one module per id; classic keeps mock, original and actual
  apart. The harness works around it by swapping `moduleCache` entries and using `?vitest_actual`, which relies on
  runtime internals (`moduleCache`, `lazyRequests`, `factories`). Optional Rolldown API: replace / restore a module, and
  a hook when a cached module is imported (0.5–1 d in `module-runner.js`).
- **F, self-import detection.** "Any import while the mock is being created" stands in for classic's call-stack check;
  an unrelated import of that id during the factory's async gap also gets the actual. Exact detection needs the
  importer at `initModule` (pass `__rolldown_module_id__`): Rolldown codegen, ~1 d.
- **B, virtual ids.** `existsSync` is a heuristic. The proper fix is Rolldown carrying the resolved id per stable id in
  the payload (payload size; a design call). Rolldown's own `#fileOf` (`import.meta`, `require`) has the same ambiguity.

The README's "`using` helper (`\0` module) goes through the mocker" class is stale: that helper loads fine now.

## Build status (mock-fix worker, 2026-12-10)

Landed in `scripts-pull/vitest-rolldown-runner5-pull.js`; data in `../pull-mock/`.

- D, G, B, C: `bcd2c03e`. G follows Vitest's `deps.interopDefault`: `exports.default` when a CommonJS actual sets
  `__esModule` and has a `default`, else `module.exports`.
- E + F (`b2251fd5`): the automock's exports object is registered before its actual runs; while a manual or redirect mock is
  created, an import of its id gets the actual module (`isSelfImport`), not memoized by `import()`.

- A: the harness keeps, per id, the mock whose exports are registered (`served`) and the module that ran before it
  (`originals`). An `import()` / external `import()` of a module that ran registers the current mock or the original
  again; a module about to run first has its cached static imports and the known externals checked the same way, so
  it gets a mock that `vi.doMock` set after its dependency ran (the user's "match classic"). Modules that ran keep
  what they imported. A factory that throws registers nothing, so the next import runs it again. Regression case:
  `vitest-rolldown-module-runner/mock-fixture/src/domock-cached.test.ts` (fails under N without A).
- Cost of A's check (vitest-unit under N, `RMR_PROFILE`, 207 test files): 1646 cached imports checked, 7.9 ms in all,
  at most 1.36 ms in one file, against 8964 ms of imports. It reads direct static imports of the modules about to run
  plus the externals, not the whole cached graph: a cached module's own imports cannot change what a new importer
  gets.

- I: the patch rewrites Vitest's `getImporter`: a stack frame in a payload is mapped to its module's file through the
  payload's source map (Node's `SourceMap`, a mapping on the frame's own line only; virtual sources give none). The
  `absolute-mock-paths` rewrite is dropped, so Vitest's messages show the specifier as written. A frame that does not
  map, or a payload without a map, falls back to resolving from the test file. `helper.test.ts` (a relative
  `vi.doMock` in `src/helpers/`) fails without the mapping. Not handled (review nits): `#` fragments or a URL
  `sourceRoot` in map sources, the wrapper's column offset on a payload's first line, Windows path keys.
- Cost of A's check on all three suites (`pull-mock/final`, `RMR_PROFILE`): Vitest 207 files, 1646 checks, 5.9 ms
  (0.07% of import time); Vite 86 files, 49513 checks, 8.8 ms (0.08%); vue 142 files, 68540 checks, 29.7 ms (0.21%,
  at most 4.78 ms in one file). Not counted: the `resolveMocks` + check on each `import()` of a cached module.

Known limitations of A, from `/code-review` (round 2 found a deadlock in the concurrency fix, so it was trimmed):

- Two concurrent `import()`s of a module being swapped to a new mock: the second can get the actual module, memoized.
- An original set aside while its top-level await is pending is restored without the pending body (no wait, its
  later error is not recorded).
- With lazy evaluation (`ROLLDOWN_LAZY_EVALUATION`, not used in these runs), modules that ran read the swapped
  module through their lazy namespace.
- A pending swap that `vi.resetModules()` interrupts registers its mock after the reset.

Known limitations of E + F, from `/code-review` (round 1 of E+F; fixing them in round 2 introduced new races, so the fixes
were trimmed as the brief asks):

- A self-import `import()` whose actual module throws keeps the rejection memoized under the id, so a later `import()`
  of the mocked id rejects too.
- An external whose mock an earlier `beforeRun` prepared but nothing imported, then re-prepared after `vi.doMock`:
  a self-import in the new factory gets the earlier mock, not the actual module.
- A self-import `import()` still pulling when the mock gets registered: a CommonJS mock is wrapped by `__toESM` again.
- An automock whose actual module throws: modules that took the partial mock in the cycle keep it after a retry.
- Pre-existing: the actual module runs by a direct factory call, so its top-level await is not awaited and a body
  error is not recorded (a retry sees partial exports). `vi.importActual` of a bare external (`@vitest/*`) loads a
  second copy by path. Mocks of `\0` virtual ids are looked up under a root-joined path.
- "Any import while the mock is created" stands in for Vitest's call-stack check (see F above).
