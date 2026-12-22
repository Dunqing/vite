# Compatibility fixes on the pull protocol: C vs N after Dunqing/rolldown `5c4ad564`

The sweep in [README.md](README.md) ran on the old protocol (Rolldown 5bf932d, Vite b0fee68). This reruns it on the
pull-protocol port, before and after the compatibility fixes, with C rerun first as the new baseline.

## Builds

- Rolldown: Dunqing/rolldown `feat/dev-module-runner`; baseline `eec006d6`, fixed `239acd86`, then `5c4ad564`. Debug binding.
- Vite: vitejs/vite `rolldown-canary` `833c1f0` (vite-M), built with `rolldown --config`, linked to that Rolldown.
- Vitest: #12149 `4e8041b`, with [scripts-pull/patch-vitest5-rolldown-module-runner-pull.mjs](scripts-pull/patch-vitest5-rolldown-module-runner-pull.mjs)
  (the Vitest 5 patch ported to `renderPatch` / `renderModuleRunnerEntry`; runner code in
  [scripts-pull/vitest-rolldown-runner5-pull.js](scripts-pull/vitest-rolldown-runner5-pull.js)).
- vuejs/core `c38f697`. Harness: [scripts-pull/](scripts-pull/) (`all.sh <C|N> <out>`, `run.sh`, `link.sh`, `compare.mjs`).

## Result (N-only failing files)

| suite              | sweep (old protocol) | baseline `eec006d6` | fixed `239acd86` | `5c4ad564` + scripts-pull `551d811` | + mock fixes (scripts-pull, see below) |
| ------------------ | -------------------- | ------------------- | ---------------- | ----------------------------------- | -------------------------------------- |
| Vitest `test/unit` | 37                   | 33                  | 24               | 19                                  | 7                                      |
| Vite unit          | 53                   | 57 (of 86 files)    | 2                | 2                                   | 2                                      |
| vuejs/core         | 7                    | 4                   | 0                | 0                                   | 0                                      |
| **total**          | **97**               | **94**              | **26**           | **21**                              | **9**                                  |

Mock fixes (mock-fix worker, 2026-12-10, Rolldown `5c4ad564` unchanged, release binding): all 12 mock files of the 21 now
pass under N and nothing new fails. C was rerun first on a fresh `/home/user/w` (same SHAs) and matches `pull-fix5/`
exactly. Every fix is in `scripts-pull/` (MOCK-PLAN.md, "Build status"): D/G/B/C `bcd2c03e`, E+F `b2251fd5`, A
`a32dc00b`, I in the commit that adds this paragraph (Vitest's `getImporter` maps a payload frame through the payload
source map; the `absolute-mock-paths` rewrite is gone). Left: the 9 files below that are not mocks. Data:
`pull-mock/` (`C/`, `final/` = N on all three suites with `RMR_PROFILE`, `g*/` per fix group). The mock fixture now
runs on this harness (`scripts-pull/fixture.sh`): 10 files / 15 tests pass under N and C (a bad runner path fails all
10 under N); `domock-cached.test.ts` is new (A).

External rule fix (upstream-drafts worker, 2026-12-10, Rolldown `5c4ad564` release binding unchanged): scripts-pull
`6c2de10f` decides whether a CommonJS file in node_modules is external with Vitest's own es-module-lexer instead of a
line regex, which took `typescript.js` for ESM and bundled it. N on all three suites (`pull-lexer/`) fails exactly the
same files as `pull-mock/final` (Vitest 8 of 225, Vite 4 of 86, vue 0 of 185), so the 9 N-only files are unchanged.

`5c4ad564` (second compatibility worker, 2026-12-10): C was rerun on a freshly set up `/home/user/w` (same SHAs) and
matches the earlier C exactly (Vitest 224/1, Vite 84/2, vue 185/0). Of the 26, these 5 now pass and nothing new fails:
top-level-this (runner option `globalThisAsTopLevelThis`), reset-modules-imports (`import()` waits for pending TLA of its
closure), mocking/automocking (the entry imports `vi.importActual`/`vi.importMock` targets), module-loader-transform and
injector-mock (the `vi.mock` path rewrite works from the AST, so the same text in a string is left alone; injector-mock's
`dynamic-import-vars` error came from that rewrite inside a template literal). Data: `pull-fix5/` (C.json from the
fresh C run). Mock plan for the remaining 12 mock files: [pull-fix5/MOCK-PLAN.md](pull-fix5/MOCK-PLAN.md).

Externals per copy and entry on demand (pre-upstream worker, 2026-12-10, Rolldown `e5bb04d4` = `0014`+`0015`, release
binding; scripts-pull `1489dca78`: mocks resolved per external key, and an empty entry, so Rolldown adds each test file
on its first import): C matches the earlier C exactly (Vitest 224/1, Vite 84/2, vue 185/0). N fails the same files and
the same tests as `pull-lexer/` (Vitest 8 of 225, Vite 4 of 86, vue 0 of 185), so the 9 N-only files are unchanged
and no suite needs the generated all-test-files entry any more. Mock fixture 10/15 under C and N. Data: `pull-entry/`.

`globalThisAsTopLevelThis` off (compat rerun worker, 2026-12-11, Rolldown `ea1598b8` release binding, Vite `833c1f0`,
Vitest #12149 `4e8041b`; scripts-pull `831931b65` with `RMR_TOP_LEVEL_THIS=0`, other runner options unchanged, empty
entry as at `1489dca78`): on a freshly set up `/home/user/w`, C matches the earlier C exactly (Vitest 224/1, Vite 84/2,
vue 185/0). N fails Vitest 9 of 225, Vite 4 of 86, vue 0 of 185: the same 9 N-only files as `pull-entry/`, plus
Vitest's `test/top-level-this.test.ts` (1 test; it passes with the option on and fails with it off when run alone).
That is 10 N-only files; no file passes under N and fails under C. Data: `pull-tlt-off/`.

Rebased onto rolldown main `7354b4bb` (2026-12-22, Rolldown `dbce81a2` release binding; Vite `833c1f0`, Vitest #12149
`4e8041b`, scripts-pull and `RMR_TOP_LEVEL_THIS=0` as above, on a freshly set up `/home/user/w`): every test has the same
result as in `pull-tlt-off/` on both sides, so the same 10 N-only files fail. Data: `pull-rebased/`.

C: Vitest 224/1, Vite 84/2 (`http.spec.ts` IPv6 and create-vite's CLI, both also fail on N), vue 185/0. No file passes
under N and fails under C. Data: `pull-baseline/` (C and N on `eec006d6`), `pull-fix3/` (N on `239acd86`; C.json is
the baseline's). `pull-fix1/` is an intermediate build (before review fixes); its numbers match `pull-fix3/` except
`dynamic-import.test.ts`.

`lazyEvaluation` removed (2026-12-22, Rolldown `61f68d34`, the rest as above): the same 10 N-only files and, test by
test, the same result on both sides, except one Vue test with a time limit on N: `computed.spec.ts` "should not lead to
exponential perf cost with deeply chained computed" took 40 ms against a limit of 30. It passed in 3 more full vue-core
runs per side and 5 runs of the file alone per side. Data: `pull-61f68d34/` (`vue-rerun1/` is the first repeat).

Mock fixture (9 files / 14 tests): passes under N and C on `239acd86`.

## What the fixes changed

- Rolldown `239acd86`: externals resolve from their importer (Vite's 46-file `@vitest/utils` class); `require` /
  `__filename` / `__dirname` per module (CommonJS always, ES modules with `commonJsGlobalsInEsm`); the
  `uninitializedExportsAsUndefined` option (TDZ reads in cycles give `undefined`, as Vite's ssrTransform getters);
  `import()` retries a failed external; `ERR_MODULE_NOT_FOUND` on unresolved computed `import()`; builtins in
  `import.meta.resolve`.
- Vitest side (scripts-pull): the runner turns both options on; `import.meta.vitest` for the test file;
  `import.meta.resolve` through Vite's `createNodeImportMeta` (ESM resolution); the external rule follows Vitest's
  classic `shouldExternalize` (`deps.moduleDirectories`, `server.deps.inline/external`, Vite `noExternal`/`external`).

Per-importer resolution cost: one `vm` script per importing file, ~10 µs each (microbenchmark, Node 24, 2000 scripts);
the external itself still loads once per id.

## Remaining N-only failures by class (21 after `5c4ad564`; struck rows fixed)

| class                                     | Vitest | Vite | vue | files                                                                                                                                                                                                                                                          |
| ----------------------------------------- | ------ | ---- | --- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| ~~mocks~~ (fixed, pull-fix5/MOCK-PLAN.md) | 12     | 0    | 0   | do-mock, do-mock-reset-modules, unmock-import, mocked, mocked-circular, mocked-import-circular, mocking/{circular-mocks, external, factory, retry-dynamic-import, self-importing, virtual}                                                                     |
| Vite plugin pipeline in bundled dev       | 4      | 1    | 0   | import-client (`__DEFINES__`), ~~injector-mock~~ (fixed: a harness rewrite, not dynamic-import-vars), web-worker-mock, web-worker-node, imports (3 tests `?url`/`@vite/client`, 1 message in classic's root-relative format); Vite worker.spec (`vite:worker`) |
| CJS interop (out of scope)                | 3      | 0    | 0   | interop, module (5 interop tests + 1 that probes `__vite_ssr_import__` to tell inlined from external), inlined (`typeof exports` in an ES module)                                                                                                              |
| function source text                      | 0      | 1    | 0   | Vite import.spec: `Function#toString` of a helper is re-indented by the factory wrapper (terser.spec now passes). Not built: needs each body printed at indent 0 and wrapped as text, with a source-map line shift, ~0.5–1 d                                   |
| ~~top-level `this`~~ (fixed)              | 1      | 0    | 0   | top-level-this: classic gives `globalThis`; payloads are strict, so `undefined` as in native ESM                                                                                                                                                               |
| ~~TLA importers do not wait~~ (fixed)     | 1      | 0    | 0   | reset-modules-imports: `y` imports `x` while x's top-level await is pending; N does not wait (known limitation). Waiting naively would deadlock the test's first phase (`x` awaits `import('./y')`).                                                           |
| ~~entry not in the graph~~ (fixed)        | 1      | 0    | 0   | mocking/automocking: `vi.importActual` of a module reached only through `import type`. The "Lazy entry module not found in cache" crash no longer occurs; the engine rejects it cleanly (`is not in the module graph`).                                        |

## Payload files and line maps (2026-12-22, Rolldown `61f68d34`)

The harness now sends payloads of 64 KB and more as temporary files and decodes one line of a payload's map per stack frame
(`RMR_PAYLOAD_FILES=0`, `RMR_LINE_MAPS=0` turn them off). With `RMR_TOP_LEVEL_THIS=0` the same 10 files fail under N only
as in `pull-61f68d34/` (8 Vitest, 2 Vite), and no test fails that passed there. Mock fixture: 10 files / 15 tests under C and N.
Tests: `scripts-pull/tests/`. Timing, limits and the recommendation:
`prototypes/rolldown-module-runner/upstream/perf/rebased-2026-12/payload-files/`.
