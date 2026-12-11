# Where the runner lives: a standalone Rolldown runner (a) or `DevRuntime` + Vite's runner (b)

Reference notes for the drafts' "Open design question" sections. Not for posting as is.

- **(a)**, the prototype: `ModuleRunner extends DevRuntime` in `rolldown/experimental/module-runner`
  (Dunqing/rolldown `feat/dev-module-runner` `ea1598b8`, `crates/rolldown_plugin_hmr/src/runtime/module-runner.js`,
  946 lines). Vitest's `VitestRolldownRunner` subclasses it (`bench-data/vitest-compat/scripts-pull/`).
- **(b)**: the environment-neutral parts move into Rolldown's `DevRuntime`
  (`runtime-extra-dev-common.js`, 1240 lines), Vite's `ModuleRunner` is the Node layer around it, and Vitest's runner
  (which extends Vite's) gets its mocks through Vite.

Sources: the Rolldown commit above, Vite `rolldown-canary` `833c1f0` (`packages/vite/src/`), the scripts-pull
harness. The line split and the size numbers below were computed; everything about Vite and Vitest work is an
estimate from reading code, nothing was built or run there.

## 1. module-runner.js, member by member

Each member counts from its leading JSDoc to the next member. "Code" leaves out comment lines. Lines inside a
member that use Node APIs are counted as Node-only (constructor: `root`, `outDir`, the `onPayloadReleased` source-map
hook; `importPatch`: the payload's source-map file; `dynamicImport`: the fallback without `resolveDynamicImport`;
`initModule`: the externals branch and the `AsyncLocalStorage` run). Script: `devruntime-option/split.mjs`.

| Side                                                       | Lines | Code lines | Members                                                                                                                                                                                                                                                                                                                                                                                                                                                                 |
| ---------------------------------------------------------- | ----: | ---------: | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Neutral, any runtime                                       |   280 |        154 | `initModule` (body-error memo, async factory → `evaluating`), `removeModuleCache`, `moduleErrors`, `requestLazy` + `#lazyPulls` (pull, then `beforeRun(modulesToRun(id))`), `loadDynamic`, `#evaluated`, `#waitForPendingBodies`, `modulesToRun`, `beforeRun`, `reset`, `__exportAll`/`__reExport` (configurable getters), `uninitializedExportsAsUndefined`                                                                                                            |
| Neutral code, server hosts only                            |   165 |         95 | `transport`, constructor (`knownGen = -1`, `maxQueryLength = Infinity`), `import(file)`, `#pullEntry` + `#entryFiles`/`#entryPulls`, `encodeHave` (entry key, no epoch before the first answer), `patchUrl`, `importPatch` (routes to `renderPatch` / `renderModuleRunnerEntry`), `dynamicImport` (routes through `resolveDynamicImport`)                                                                                                                               |
| Node-only                                                  |   415 |        208 | `evaluatePayload` (`vm`), externals (`externals`, `externalErrors`, `externalSources`, `loadExternal`, `externalKey`, `#scopeOf`, `#load`, `#registerExternal`, `importExternal`, `importNative`, `#importFrom`), `import.meta` / `require` / `__filename` / `__dirname` (`importMeta`, `createImportMeta`, `commonJsGlobal`, `#fileOf`, `#resolveFrom`), source maps (`sourceMaps`, `getSourceMap`, `#payloadFiles`), `toStableId`, `root`, `outDir`, `#runningBodies` |
| Not proposed (lazy evaluation, `globalThisAsTopLevelThis`) |    43 |         26 | `lazyExports`, `#lazyNamespaces`, the option                                                                                                                                                                                                                                                                                                                                                                                                                            |
| Header, imports, typedefs                                  |    43 |          8 |                                                                                                                                                                                                                                                                                                                                                                                                                                                                         |

Two of the brief's neutral candidates are less neutral than they look:

- **TLA waits** are neutral code, but `#waitForPendingBodies` must skip the bodies the current code runs in, or an
  `import()` from a module's own top-level await never settles. It finds them with `AsyncLocalStorage`
  (`#runningBodies`, `module-runner.js:223-231`), which browsers don't have. Moved without it, a page would need the
  waits off or a hook the Node layer fills in.
- **Configurable exports** are a deviation from native namespaces, made for `vi.spyOn`. Rolldown's page helper
  (`runtime-base.js:212-221`) defines non-configurable getters, as a browser does. Moving `__exportAll`/`__reExport`
  as is would change every page; they belong behind an option or in the Node layer.

## 2. Browser cost of (b)

Pages get `DevRuntime` from `rolldown/experimental/runtime`: Vite's `client/bundledDevClient.ts:2` and its SSR runner
(`module-runner/runner.ts:2`) import the same module, and the default runtime string is built from the same file.
So whatever moves into `DevRuntime` ships to every bundled-dev page.

Measured with a scratch move (`devruntime-option/measure.sh`; nothing landed): the members appended as a subclass in
the same file, their Node-only lines dropped (no externals, `AsyncLocalStorage` replaced by "no running body"),
minified with esbuild 0.24.2.

| `runtime-extra-dev-common.js`     | Minified | gzip -9 | Brotli |
| --------------------------------- | -------: | ------: | -----: |
| `ea1598b8` as is                  |   11 254 |   3 821 |  3 461 |
| + neutral members                 |   14 281 |   4 719 |  4 242 |
| + neutral and server-host members |   16 237 |   5 318 |  4 790 |

So **+0.9 KB gzip (+23%)** for the neutral part and **+1.5 KB gzip (+39%)** with the host routing too. A real merge
would replace `requestLazy`, `loadDynamic`, `initModule`, `removeModuleCache`, `encodeHave` and `importPatch` instead
of wrapping them, so it would come out somewhat smaller; the subclass is an upper bound of the right size.

Hot-path cost for page HMR, from the code (not timed):

- Each module init: one more `Map.has` (`moduleErrors`), a `try`/`catch` and an async-function check of the factory.
  Async factories also get an `evaluating` entry and a `.finally`.
- First `import()` of a lazy boundary: `modulesToRun` walks the static closure of the target (a BFS over
  `staticImports`), then awaits `beforeRun`; `#waitForPendingBodies` returns at once while nothing is evaluating. The
  BFS is the only cost that grows with the graph; it can be skipped while `beforeRun` is the default no-op.
- Each HMR eviction: two more `Map.delete`s.
- Behavior, not speed: a module whose body threw rethrows that error on every later import until it is evicted
  (native semantics; today a page's static re-import returns the half-initialized exports).

A variant of (b) costs pages nothing: put the neutral and host members in a `ServerDevRuntime extends DevRuntime` in a
separate Rolldown entry (for example `rolldown/experimental/server-runtime`) that only Vite's runner imports. That is
(a) without the Node layer.

## 3. What Vite's `ModuleRunner` would need (canary `833c1f0`)

| Change                                                                                   | Where                                                                                                                                                                                                                                                                                                                                                                             | Rough size                                                                             |
| ---------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------- |
| Fetch the entry with `renderModuleRunnerEntry` instead of a prebuilt chunk               | `fetchBundledModule`'s no-importer branch (`node/ssr/fetchModule.ts:177-192`, the "Entrypoint ... was not defined" error) becomes a pull; `runner.import()` (`runner.ts:160-191`) pulls through the runtime instead of `cachedModule(url)` + `rolldownModuleId`; the wait for the initial build (`:147`) goes for an empty input                                                  | 0.5–1 day, plus Vite taking a Rolldown release with the API (canary declares `~1.3.4`) |
| Consume `devMode.moduleRunner` payloads instead of `ssrTransform` on chunks and payloads | `BundledDev`'s `devMode` options (server environments only); drop `ssrTransform` in `transformBundledPayload` and the chunk path (`fetchModule.ts:237-261`, `:265-288`); the runtime must answer `loadExternal`, `importMeta`, `commonJsGlobal`, which is the Node-only side above (~415 lines in JS, partly covered by Vite's `createNodeImportMeta` and evaluator)              | 1–2 days                                                                               |
| Externals per importer copy                                                              | Today each external is a server fetch resolved with `tryNodeResolve` from the importer and cached by URL (`runner.ts:366`, `fetchModule.ts:67-94`); whether two copies stay apart there is unverified. Either port `#registerExternal`'s keys (~130 lines) and resolve in the runner (0 round trips), or keep the server resolve (1 fetch per specifier) and key by resolved file | 0.5–1 day                                                                              |
| Module-level hooks instead of URL-keyed caching, so `vi.mock` sees modules               | `createRolldownDevRuntime` and `rolldownDevRuntime` are private (`runner.ts:68`, `:596-646`): a subclass needs a protected factory or accessor for the runtime, and a decision on what `EvaluatedModules` holds when modules live in the runtime registry (today: one node per chunk or payload URL, which Vitest's mocker and invalidation read)                                 | 1–2 days of code; the API shape is a Vite maintainer decision                          |

Total on the Vite side: roughly 3–6 days, all in `module-runner/runner.ts`, `node/ssr/fetchModule.ts` and
`node/server/bundledDev.ts`, plus the Rolldown move itself (1–2 days with tests, more if the page-visible behavior
changes above get gated).

## 4. What Vitest would change

Its mock layer would subclass Vite's runner (as `VitestModuleRunner` already does) and reach the module hooks through
whatever Vite exposes for the runtime, instead of subclassing Rolldown's `ModuleRunner` as a second runner class.

- **Goes away:** the second runner class and its wiring to Vite's interceptor, `createNodeImportMeta` and error frames
  (vitest.md items 4 and 7): Vite's runner already owns those. The `rolldownRunner*` RPCs in `createMethodsRPC`
  (item 1) shrink to whatever Vite's transport does.
- **Remains:** the mocker's reliance on registry internals. The harness reads `moduleCache` (15 uses),
  `externals`/`externalErrors`/`externalSources` (15), `factories` (4), `lazyRequests` (2), `moduleErrors` (4),
  `staticImports`, `evaluating` (`vitest-rolldown-runner5-pull.js`). Under (b) those live in `DevRuntime` or in Vite's
  Node layer, still private to Vitest. The public replace/restore API that README.md recommends before a Vitest PR is
  needed either way; under (b) it is a Vite API plus a `DevRuntime` one, not a Rolldown runner API.
- **Changes shape:** externals keys (`<id>\0<dir>`) and `externalKey` become whatever Vite picks in section 3.

## 5. Which measurements carry over

- **Carry over:** the engine side of perf/render-reuse: first-visit scans, render cost, render-cache hit rate
  (93.6% of factories), lock hold and wait times, and the main-process memory. (b) calls the same
  `renderModuleRunnerEntry`/`renderPatch` with the same payloads. LOCK-DESIGN.md is unaffected.
- **Carry over, with a re-check:** compatibility's 10 runner-only failures (PULL-RESULTS.md, `pull-tlt-off/`). They
  come from the bundled-dev plugin pipeline, CJS interop and `Function#toString`, which sit in the engine and the
  payloads; a re-run on Vite's runner would confirm none moved.
- **Need re-measuring:** module load per file on svelte.dev and nuxt (the headline numbers), because the runner side
  changes: Vite's evaluator and an `EvaluatedModules` node per payload instead of `vm.runInThisContext`, and the
  externals path chosen in section 3. Also the mock fixture and MOCK-PLAN results, since the mock layer is rewritten.
- **New in (b):** page runtime size and, if the BFS is not gated, page HMR timing.

## 6. Recommendation (mine; maintainers decide)

**Propose (a) first, and put (b) in the Rolldown issue as an open question addressed to Vite's maintainers.** The
engine API (`devMode.moduleRunner`, `renderModuleRunnerEntry`, `resolveDynamicImport`) is the same in both, and it is
what the measured gains come from. (a) changes nothing for pages and nothing in Vite, so it can land as experimental
on its own. (b) is where convergence leads if Vite wants Vitest on its own runner, but it needs a Vite public-API
decision and a Rolldown release in Vite before anything is usable, and +0.9–1.5 KB gzip on every page unless the
neutral part ships in a server-only entry. The neutral/Node split above keeps a later move mechanical.

What maintainers would need to decide:

- **Rolldown:** whether `DevRuntime`, which ships to pages, may carry server-only hooks, and if so whether behind a
  separate server entry (no page cost) or in the page runtime (+0.9–1.5 KB gzip, configurable exports and TLA waits
  gated off for pages).
- **Vite:** whether its `ModuleRunner` should own the Node layer for bundled environments (Rolldown payloads,
  externals in the runner, entry pulls), and what a subclass may override on the runtime it holds, given that
  `EvaluatedModules` is per URL today.
- **Vitest:** whether to wait for Vite's hooks (b) or adopt a Rolldown runner subclass first (a) and move later.
