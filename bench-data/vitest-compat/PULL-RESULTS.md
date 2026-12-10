# Compatibility fixes on the pull protocol: C vs N after Dunqing/rolldown `239acd86`

The sweep in [README.md](README.md) ran on the old protocol (Rolldown 5bf932d, Vite b0fee68). This reruns it on the
pull-protocol port, before and after the compatibility fixes, with C rerun first as the new baseline.

## Builds

- Rolldown: Dunqing/rolldown `feat/dev-module-runner`; baseline `eec006d6`, fixed `239acd86`. Debug binding.
- Vite: vitejs/vite `rolldown-canary` `833c1f0` (vite-M), built with `rolldown --config`, linked to that Rolldown.
- Vitest: #12149 `4e8041b`, with [scripts-pull/patch-vitest5-rolldown-module-runner-pull.mjs](scripts-pull/patch-vitest5-rolldown-module-runner-pull.mjs)
  (the Vitest 5 patch ported to `renderPatch` / `renderModuleRunnerEntry`; runner code in
  [scripts-pull/vitest-rolldown-runner5-pull.js](scripts-pull/vitest-rolldown-runner5-pull.js)).
- vuejs/core `c38f697`. Harness: [scripts-pull/](scripts-pull/) (`all.sh <C|N> <out>`, `run.sh`, `link.sh`, `compare.mjs`).

## Result (N-only failing files)

| suite                 | sweep (old protocol) | baseline `eec006d6` | fixed `239acd86` |
| --------------------- | -------------------- | ------------------- | ---------------- |
| Vitest `test/unit`    | 37                   | 33                  | 24               |
| Vite unit             | 53                   | 57 (of 86 files)    | 2                |
| vuejs/core            | 7                    | 4                   | 0                |
| **total**             | **97**               | **94**              | **26**           |

C: Vitest 224/1, Vite 84/2 (`http.spec.ts` IPv6 and create-vite's CLI, both also fail on N), vue 185/0. No file passes
under N and fails under C. Data: `pull-baseline/` (C and N on `eec006d6`), `pull-fix3/` (N on `239acd86`; C.json is
the baseline's). `pull-fix1/` is an intermediate build (before review fixes); its numbers match `pull-fix3/` except
`dynamic-import.test.ts`.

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

## Remaining N-only failures by class (26)

| class                                 | Vitest | Vite | vue | files                                                                                                                                                                                                 |
| ------------------------------------- | ------ | ---- | --- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| mocks (out of scope)                  | 13     | 0    | 0   | do-mock, do-mock-reset-modules, unmock-import, mocked, mocked-circular, mocked-import-circular, mocking/{circular-mocks, external, factory, retry-dynamic-import, self-importing, virtual}; module-loader-transform (the harness rewrites `vi.mock('./b')` inside a test's string literal) |
| Vite plugin pipeline in bundled dev   | 5      | 1    | 0   | import-client (`__DEFINES__`), injector-mock (dynamic-import-vars), web-worker-mock, web-worker-node, imports (3 tests `?url`/`@vite/client`, 1 message in classic's root-relative format); Vite worker.spec (`vite:worker`) |
| CJS interop (out of scope)            | 3      | 0    | 0   | interop, module (5 interop tests + 1 that probes `__vite_ssr_import__` to tell inlined from external), inlined (`typeof exports` in an ES module)                                                       |
| function source text                  | 0      | 1    | 0   | Vite import.spec: `Function#toString` of a helper is re-indented by the factory wrapper (terser.spec now passes)                                                                                        |
| top-level `this`                      | 1      | 0    | 0   | top-level-this: classic gives `globalThis`; payloads are strict, so `undefined` as in native ESM                                                                                                      |
| TLA importers do not wait             | 1      | 0    | 0   | reset-modules-imports: `y` imports `x` while x's top-level await is pending; N does not wait (known limitation). Waiting naively would deadlock the test's first phase (`x` awaits `import('./y')`). |
| entry not in the graph                | 1      | 0    | 0   | mocking/automocking: `vi.importActual` of a module reached only through `import type`. The "Lazy entry module not found in cache" crash no longer occurs; the engine rejects it cleanly (`is not in the module graph`). |
