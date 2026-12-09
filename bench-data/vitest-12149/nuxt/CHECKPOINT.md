# nuxt checkpoint: one full-suite run per side

nuxt/nuxt `5616c735`, `vitest run --project unit --maxWorkers=4 --no-fsModuleCache`, fixtures prepared one at a time
beforehand. Same builds as svelte.dev (Vitest #12149 `4e8041b`, Vite M / P on `b0fee68`, Rolldown `1f268ae3` release).
The app's Vitest 5.1.2 is replaced by the #12149 build.

| Side                    | Files                            | Tests                                     |
| ----------------------- | -------------------------------- | ----------------------------------------- |
| C                       | 326 passed, 1 skipped            | 4900 passed, 10 skipped                   |
| C2                      | same as C                        | same                                      |
| V (`lazyImports: true`) | 20 failed, 306 passed, 1 skipped | 71 failed, 4697 passed, 34 skipped (4802) |
| P                       | same as C                        | same                                      |
| N                       | same as C                        | same                                      |

N now passes the whole suite on #12149's Vitest, as it did on 5.1.2 with 0001–0009. V's failures (not fixed, per the
brief), by cause:

1. **Missing named exports are a link error (16 files).** nuxt aliases `#build/nuxt.config.mjs` and
   `#internal/nuxt/paths` to `test/mocks/nuxt-config.ts` and `test/mocks/paths.ts`, which lack some names the app
   imports (`appId`, `appHead`, `rawVaporSlotKey`, `cookieStore`; `publicAssetsURL`). The classic runner gives
   `undefined` for those; #12149's linker throws `SyntaxError: The requested module '/test/mocks/nuxt-config.ts' does
   not provide an export named 'appId'`, as native ESM does. Files: nuxt/{chunk-reload-crawler, navigate-to-early-return,
   nuxt-error, pages-validate, plugin-island-dependencies, runtime-config-guard, prerender-plugin, client-head,
   is-changing-page, use-cookie-streaming, component-utils}, vite-server/{route-rules, renderer-error, fetch},
   nitro-server/{renderer-options, island-prerender}.
2. **vue-router resolved with the `import` condition instead of `node` (2 files, nuxt-link-ssr: 8 tests, pages: 2).**
   V loads `vue-router/dist/vue-router.js`, the bundler build, which reads the `__VUE_OPTIONS_API__` compile-time flag:
   `ReferenceError: __VUE_OPTIONS_API__ is not defined`. Under classic, vue-router is external and Node picks
   `vue-router.node.mjs` (the `node` condition), which has no such flag.
3. **An external's namespace has an extra `default` (1 file, auto-imports.test.ts).** `Object.keys(import * as Vue)`
   includes `default` under V and not under classic: `expected [ 'default' ] to deeply equal []`.
4. **CommonJS default interop (1 file, kit/module.test.ts "loads cjs-interop-module").** A CommonJS module with
   `__esModule` + `exports.default` is not unwrapped as Vitest's external interop does: `NUXT_B8016: The Nuxt module
   'cjs-interop-module' is not a function.` (N had the same gap before its `runExternalModule` override.)

V engages #12149's loader: with `V12149_TRACE=1`, `fetchModuleGraph` was logged 42 times for 2 test files.

Timed: the 306 files that pass on every side (`timed-files.txt`); excluded: the 20 V failures above and
`vapor-slot.test.ts` (skipped on every side).
