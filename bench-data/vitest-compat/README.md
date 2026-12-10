# Rolldown module runner (N) as a drop-in for Vitest's classic runner (C): compatibility sweep

Three suites, each run in full once under C and once under N on the same builds. Any file that failed on one side
only was rerun once: every N-only failure reproduced, and no file failed only under C. Correctness only, no timing,
and none of N's failures were fixed.

| suite                                                 | upstream                                      | C files pass/fail    | N files pass/fail    | N-only failures | stays classic (environment)         | details                              |
| ----------------------------------------------------- | --------------------------------------------- | -------------------- | -------------------- | --------------- | ----------------------------------- | ------------------------------------ |
| Vitest `test/unit` (was `test/core`), threads project | vitest-dev/vitest `4e8041b` (#12149)          | 224 / 1              | 187 / 38             | 37              | 20 (jsdom, happy-dom, edge, custom) | [vitest-unit](vitest-unit/README.md) |
| Vite unit tests                                       | Dunqing/vite `b0fee68` + ssr-chunk-cache diff | 78 / 2               | 25 / 55              | 53              | 0                                   | [vite-unit](vite-unit/README.md)     |
| vuejs/core `unit`, `unit-gc`, `unit-jsdom`            | vuejs/core `c38f697`                          | 184 / 0 (+1 skipped) | 177 / 7 (+1 skipped) | 7               | 32 (jsdom)                          | [vue-core](vue-core/README.md)       |

**Builds (all suites):**

- Vitest: #12149 (`4e8041b`) with the N dist patches from `../vitest-12149/scripts`, active only with
  `VITEST_ROLLDOWN_MODULE_RUNNER=1`.
- Vite: vite-M (`b0fee68` + `vitest-rolldown-bundled/vite-b0fee68-ssr-chunk-cache.diff`).
- Rolldown: Dunqing/rolldown `5bf932d3` (release binding).
- N config: `scripts/runner-config.mjs`, the nuxt/svelte.dev one; only its magic-string path is configurable.

Harness: `scripts/` (`link.sh`, `run.sh`, `compare.mjs`, `errors.mjs`). Node 24.22.3, 4 vCPU.

## N-only failures by class (files, all suites)

A file is counted once, under its main cause. "Hidden" means behind a first error, seen only in a diagnostic run.

| class                                     | Vitest | Vite          | vue | total      | causes                                                                                                                                                                                                                                                                |
| ----------------------------------------- | ------ | ------------- | --- | ---------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| resolution/externals                      | 6      | 46            | 0   | **52**     | externals are imported from the project root, not the importer (46); Vitest's `deps.moduleDirectories` / `server.deps.external` / `noExternal` aren't mapped to N's external rule (5); error text (1)                                                                 |
| module semantics                          | 11     | 7 [31 hidden] | 7   | **25**     | TDZ in import cycles (9, 33 with hidden); payloads run in sloppy mode (7); no `require` / `__filename` / `__dirname` / `exports` in inlined modules (5); `import.meta.vitest` (2); CJS interop details (2); function source text contains runner rewrites (1, hidden) |
| mocks                                     | 13     | 0             | 0   | **13**     | automock in cycles and self-imports (4); `__mocks__` for plugin-virtual modules (2); doMock/resetModules/unmock lifecycle (3); the `using` lowering helper (`\0` module) goes through the mocker (2); mocking a classic-external module (1); factory result (1)       |
| Vite plugin pipeline in bundled dev (new) | 5      | 0             | 0   | **5**      | `@vite/client` `__DEFINES__`; `?url` assets become `data:` URLs; workers (`vite:worker` needs the module graph; `@vitest/web-worker` times out); `dynamic-import-vars` can't parse a file                                                                             |
| registry/reset                            | 1      | 0             | 0   | **1**      | TDZ in a cycle after `vi.resetModules()`, probably the TDZ fallback below                                                                                                                                                                                             |
| runner crash                              | 1      | 0             | 0   | **1**      | Rolldown `Lazy entry module not found in cache` for a module reached only through `vi.importActual`                                                                                                                                                                   |
| environment not supported                 | —      | —             | —   | 0 failures | 52 files (20 Vitest, 32 vue) stay on classic because they use jsdom or other non-node environments                                                                                                                                                                    |
| **total**                                 | 37     | 53            | 7   | **97**     |                                                                                                                                                                                                                                                                       |

## What each class would take (estimates, not measured)

| item                                                                                   | size                      | what it would take                                                                                                                                                                                                                                                                                                                                                                 |
| -------------------------------------------------------------------------------------- | ------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Externals resolved from the importer                                                   | medium                    | Change `importNative`: import a bare external relative to the module that imports it, or resolve it to a path at build time (Rolldown knows the importer; payload `loadExternal` lines carry only the id). This is the open item in HANDOFF.md. It alone fails 46 of Vite's 80 files.                                                                                              |
| TDZ fallback in cycles                                                                 | small                     | Vite's SSR transform wraps every export getter in `try { return x } catch {}` (`ssrTransform.ts:138-141`, "backward compat"), so classic reads `undefined` where N throws. N would need the same opt-in behavior in its export getters for drop-in compatibility. It is a deliberate spec deviation, so it needs a decision first.                                                 |
| Strict mode                                                                            | small                     | The payload wrapper (`vm.runInThisContext("(async function (__rolldown_runtime__) {…})")`) has no `"use strict"`. Classic evaluates inlined code in strict mode. Check how CJS modules bundled into a payload behave once it is strict.                                                                                                                                            |
| CJS globals in inlined modules                                                         | small–medium              | Classic gives each inlined module `require`, `__filename`, `__dirname` and `exports`. N would need per-module values: a `createRequire` per module id, plus codegen that references them.                                                                                                                                                                                          |
| `import.meta.vitest` (in-source tests)                                                 | small                     | Let Vitest set `import.meta.vitest` through the runner's `importMeta` hook.                                                                                                                                                                                                                                                                                                        |
| Vitest's deps rules (`moduleDirectories`, `server.deps.external/inline`, `noExternal`) | small–medium              | Build N's `external` function from the project's resolved Vitest/Vite options instead of the fixed "path contains `/node_modules/`" rule. It is integration code, not Rolldown.                                                                                                                                                                                                    |
| CJS interop details                                                                    | medium                    | Match classic's `interopDefault` rules: nested `default`, bare `exports`, arrays. Several cases, each small, with an unknown tail.                                                                                                                                                                                                                                                 |
| Mocks                                                                                  | large                     | At least five separate mechanisms: interception of imports inside one payload (cycles, self-imports), `__mocks__` redirects for virtual modules, the doMock/resetModules/unmock lifecycle, keeping Rolldown helper modules out of the mocker, and mocking modules that classic externalizes. Vitest's mock tests are the main coverage; nuxt and svelte.dev didn't exercise these. |
| Vite plugin pipeline in bundled dev                                                    | medium–large, mostly Vite | Client injections, asset `?url`, workers and `dynamic-import-vars` behave differently in a bundled ssr environment. Each one is Vite bundled-dev work rather than runner work.                                                                                                                                                                                                     |
| Lazy-entry crash                                                                       | small–medium              | A Rolldown bug (`UNHANDLEABLE_ERROR`); it needs a repro from `automocking.spec.ts`.                                                                                                                                                                                                                                                                                                |
| Function source text (`toString`)                                                      | unknown                   | Vite's terser worker serializes a function that, under N, contains `__rolldown_runtime__`. It may be rare outside Vite itself.                                                                                                                                                                                                                                                     |
| Non-node environments                                                                  | large                     | 52 files run on the client environment and stay classic. Making N a full drop-in there means a bundled client-environment engine in a jsdom/happy-dom global.                                                                                                                                                                                                                      |

Overall estimate: the small items (strict mode, TDZ fallback, `import.meta.vitest`, CJS globals) plus importer-relative
externals and the deps rules would clear about 73 of the 97 files:

- Vite: 52 of 53 (terser's `toString` remains);
- vue: all 7;
- Vitest: 14 of 37 (strict 4, CJS globals 3, in-source 2, deps rules 5).

That assumes no failures are still hidden behind the ones seen. Mocks, CJS interop and Vite's bundled-dev plugin gaps
are what remain, nearly all of them in Vitest's own suite.

## Not run

- Vitest `forks` and `vmThreads` projects. `forks` should match `threads`; `vmThreads` uses Vitest's VM runner, which
  the N patch doesn't cover.
- Vitest's `test/e2e`, `test/coverage-test`, `test/workspaces`, `test/node-runner` and `test/typescript`. Each test
  spawns its own Vitest with fixture configs, so the N config can't be injected without editing every fixture.
- vuejs/core `e2e` and `e2e-browser` (dropped in the harness config; see vue-core).
