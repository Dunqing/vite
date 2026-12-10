# Vite's unit tests (`packages/vite`, node environment) under classic (C) and the Rolldown module runner (N)

Correctness only: no timing, no fixes.

## Result

| run                                                          | files passed / failed | tests passed / failed / skipped |
| ------------------------------------------------------------ | --------------------- | ------------------------------- |
| C                                                            | 78 / 2                | 1294 / 35 / 7                   |
| N                                                            | 25 / 55               | 377 / 34 / 4                    |
| N, diagnostic: `@vitest/utils` made resolvable from the root | 47 / 33               | 926 / 37 / 4                    |

- **C failures:**
  - `http.spec.ts` (1 test): an IPv6 listen (`EAFNOSUPPORT`) that the container doesn't support. On N the whole file
    fails earlier, so it shows up in `raw/compare.md` but isn't counted as an N-only failure.
  - `packages/create-vite/__tests__/cli.spec.ts` (34 tests): it spawns `node packages/create-vite`, which isn't built in
    this setup (only Vite's bundle is). It fails the same way on N, and it isn't counted.
- **N-only failures:** 53 files (54 rows in `raw/compare.md`, minus `http.spec.ts`). All 54 failed again on a rerun of
  those files (`raw/rerun/`).
- No file passes under N and fails under C.
- All 80 files run in the node environment (no jsdom), so none stays classic for that reason.

## Setup

- **Upstream:** Dunqing/vite `b0fee68` + `vitest-rolldown-bundled/vite-b0fee68-ssr-chunk-cache.diff`. This is the
  suite's own source and also the Vite that Vitest runs on (vite-M); the bundle was built with `rolldown --config`.
  `pnpm build` can't spawn pnpm here, and types aren't needed.
- **Vitest:** the #12149 build (`4e8041b`, N dist patches; see `../vitest-unit/README.md`). vite-M's `vitest` 5.1.2 is
  replaced with a symlink to it (`../scripts/link.sh`).
- **Rolldown:** Dunqing/rolldown `5bf932d3`, release binding.
- **Config:** `vitest.compat.config.ts` at vite-M's root (copy in `config/`): the repository's `vitest.config.ts`, plus
  `../scripts/runner-config.mjs` under N with entries `packages/**/__tests__/**/*.spec.[tj]s`. The suite's own options
  apply on both sides, including `isolate: false`.
- **Run:** `../scripts/run.sh vite-unit C|N raw`. Raw data is in `raw/`:
  - `C.*`, `N.*`, `compare.md`;
  - `rerun/`;
  - `diag-root-vitest-utils/`: N with a temporary symlink `vite-M/node_modules/@vitest/utils` →
    `packages/vite/node_modules/@vitest/utils`, removed after the run. It shows what the first error hides; it is not
    a fix and not the N result.

## Failures under N only (53 files)

| files                                                                                                                                                                                                                                                                                                                     | error                                                                                                                                                                                             | class                                                                                                                                                                                                                                                                                                                                                                                                     |
| ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 47 files (every file whose import graph reaches `src/node/plugins/forwardConsole.ts`, for example config, build, dev, css, html, the ssr runtime specs)                                                                                                                                                                   | `Cannot find package '@vitest/utils' imported from /home/user/w/vite-M/__rolldown_module_runner__.js`                                                                                             | resolution/externals: `forwardConsole.ts` imports `@vitest/utils/source-map`, a devDependency of `packages/vite` that isn't hoisted to the root. Vite's ssr resolver keeps the external bare, and N's `importNative` imports bare externals from `<root>/__rolldown_module_runner__.js`, not from the importer. This is the open item "externals load from the project root, not the importer's package". |
| 7 files in the main run, 31 in the diagnostic run: optimizer/cacheDir, lockfileHash, rolldownDepPlugin, tsconfig, plugins/import, plugins/resolve, server/hmr; then also environment, filterRegex, resolve, hooks, worker, the ssr runtime specs, indexHtml, watcher, … (list in `raw/diag-root-vitest-utils/compare.md`) | `ReferenceError: Cannot access 'buildEnvironmentOptionsDefaults' before initialization` at `config.ts:877`, through a getter in `dist/lazy_compile_71.js`; or the same for `serverConfigDefaults` | module semantics: TDZ in Vite's `config.ts` ↔ `build.ts` / `server` import cycle. Under N, `config.ts` evaluates before the module that declares the constant, and the binding throws. Classic passes the same files because it reads `undefined` there (see below).                                                                                                                                      |
| plugins/terser.spec.ts (3/4, diagnostic run)                                                                                                                                                                                                                                                                              | `[plugin vite:terser] ReferenceError: __rolldown_runtime__ is not defined`                                                                                                                        | module semantics: Vite's terser plugin runs a function in a worker from its source text (`Function.prototype.toString`). Under N that text contains the payload's rewritten `import()` (`__rolldown_runtime__…`), which the worker doesn't have.                                                                                                                                                          |

**TDZ cause (checked after the run):** classic doesn't evaluate in a different order; it hides the TDZ. Vite's SSR
transform defines every export getter as `() => { try { return local } catch {} }` ("fallback to `undefined` for
backward compat", `packages/vite/src/node/ssr/ssrTransform.ts:138-141` at b0fee68). So a read inside a cycle before
the declaration runs gives `undefined` under classic. N's getters, like native ESM, throw.

**Which one it is: (b), classic silently reads `undefined`; N's order is correct.** A repro is in `tdz-repro/`. The
graph is entry → `b` → `a` → `b` (cycle), with `a` reading `b`'s `const` at top level, the same shape as `config.ts`
reading `buildEnvironmentOptionsDefaults`.

| runner                                    | result                                                                                                                  |
| ----------------------------------------- | ----------------------------------------------------------------------------------------------------------------------- |
| native Node ESM (`node native/entry.mjs`) | `ReferenceError: Cannot access 'bDefault' before initialization`                                                        |
| N                                         | the same `ReferenceError`                                                                                               |
| C                                         | passes, with `aConst.b === undefined`: `a` also ran before `b`, so the order is the same, and the read gave `undefined` |

So it is not a Rolldown ordering bug. Logs: `tdz-repro/{native,C,N}.log`. The repro ran from a temporary directory
in vite-M (removed afterwards) with `../scripts/run.sh vite-unit C|N <out> <spec>`.

### By class (files, main N run; the diagnostic run's split in brackets)

| class                                                                     | files                                                 |
| ------------------------------------------------------------------------- | ----------------------------------------------------- |
| resolution/externals (externals resolved from the root, not the importer) | 46 [0]                                                |
| module semantics: TDZ in an import cycle                                  | 7 [31]                                                |
| module semantics: function source text contains runner rewrites           | 0 [1] (hidden behind the first error in the main run) |

The resolution/externals count is 46: `http.spec.ts` is one of the 47 files with that error, but it fails on C too.

After the root-resolution item, the TDZ cycle is what would block Vite's own suite. It is one cause across 31 files,
so it's one item to investigate, not 31.
