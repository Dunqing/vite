# vuejs/core unit tests under classic (C) and the Rolldown module runner (N)

Correctness only: no timing, no fixes.

## Result

| side | files passed / failed (+ skipped) | tests passed / failed / skipped |
| ---- | --------------------------------- | ------------------------------- |
| C    | 184 / 0 (+1)                      | 4416 / 0 / 6                    |
| N    | 177 / 7 (+1)                      | 4286 / 76 / 6                   |

- 7 files fail under N only, and all 7 failed again on a rerun (`raw/rerun/`, same 76 tests).
- **Environment:** 32 of the 185 files are in the `unit-jsdom` project (`packages/{vue,vue-compat,runtime-dom}`,
  `environment: 'jsdom'`). They run on Vite's `client` environment, so they stay on the classic runner under N and
  pass on both sides. The other 153 files (projects `unit` and `unit-gc`, node environment) run through N.
- No file passes under N and fails under C.

## Setup

- **Upstream:** vuejs/core `c38f697` (main, 2026-12-10). `pnpm install --frozen-lockfile`, no build (the tests use source aliases).
- **Vitest:** the #12149 build (`4e8041b`, N dist patches), replacing core's vitest 4.1.12 (symlink, `../scripts/link.sh`).
  Vite is vite-M, and Rolldown is `5bf932d3` (release binding).
- **Config:** `vitest.compat.config.ts` at core's root (copy in `config/`). The projects extend the root config, so
  `runner()` on the root covers `unit` and `unit-gc`.
- **Harness fix (both sides):** the config drops the `e2e` and `e2e-browser` projects. Its `@vitest/browser-playwright`
  4.1.12 throws in its `config` hook under Vitest 5.2.0-beta.1 (`Cannot read properties of undefined (reading
  'project')`), which stopped every project from starting. Neither project is part of this sweep.
- **Run:** `../scripts/run.sh vue-core C|N raw --project unit --project unit-gc --project unit-jsdom`.
- **Data:** `raw/C.*`, `raw/N.*`, `raw/compare.md`, `raw/rerun/`.

## Failures under N only (7 files)

| file                                                       | N failed/tests | error                                                                                                                                                                                      | class                                                        |
| ---------------------------------------------------------- | -------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | ------------------------------------------------------------ |
| server-renderer/\_\_tests\_\_/render.spec.ts               | 70/219         | `require is not defined` in `renderToNodeStream` (`src/renderToStream.ts:119`, `require('node:stream')`). 68 tests fail on that directly; 2 miss an expected warning after the same error. | module semantics: CJS globals (`require`) in inlined modules |
| compiler-sfc/\_\_tests\_\_/compileStyle.spec.ts            | 3/26           | `__dirname is not defined`                                                                                                                                                                 | module semantics: CJS globals                                |
| reactivity/\_\_tests\_\_/reactive.spec.ts                  | 1/39           | failed set on a readonly/frozen target: expected to throw                                                                                                                                  | module semantics: payload runs in sloppy mode                |
| reactivity/\_\_tests\_\_/ref.spec.ts                       | 1/38           | `toRef` getter assignment: expected to throw                                                                                                                                               | module semantics: sloppy mode                                |
| runtime-core/\_\_tests\_\_/componentPublicInstance.spec.ts | 1/20           | setting a read-only proxy property: expected to throw                                                                                                                                      | module semantics: sloppy mode                                |
| runtime-core/\_\_tests\_\_/helpers/renderSlot.spec.ts      | file           | `Cannot access 'devtools' before initialization`                                                                                                                                           | module semantics: TDZ in an import cycle                     |
| runtime-core/\_\_tests\_\_/scheduler.spec.ts               | file           | `Cannot access 'ErrorTypeStrings' before initialization`                                                                                                                                   | module semantics: TDZ in an import cycle                     |

**TDZ cause (checked after the run):** classic doesn't evaluate in a different order; it hides the TDZ. Vite's SSR
transform defines every export getter as `() => { try { return local } catch {} }` ("fallback to `undefined` for
backward compat", `packages/vite/src/node/ssr/ssrTransform.ts:138-141` at b0fee68). So a read inside a cycle before
the declaration runs gives `undefined` under classic. N's getters, like native ESM, throw.

### By class (files)

| class                                             | files                        |
| ------------------------------------------------- | ---------------------------- |
| module semantics: CJS globals                     | 2                            |
| module semantics: sloppy mode                     | 3                            |
| module semantics: TDZ in an import cycle          | 2                            |
| environment not supported (stays classic, passes) | 32 jsdom files, not failures |

There are no mock or resolution failures here: vuejs/core barely mocks, and it bundles its packages through aliases.
