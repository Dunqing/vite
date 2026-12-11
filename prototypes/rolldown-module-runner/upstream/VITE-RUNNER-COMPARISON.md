# Vite's bundled-dev SSR runner vs the Rolldown module runner

Reference notes for the drafts' "Relation to Vite's module runner" sections. Not for posting as is.

Sources, read 2026-12-11:

- vitejs/vite main `a94217f5` (2026-12-11), paths under `packages/vite/src/`.
- vitejs/vite `rolldown-canary` `833c1f0` (2026-12-10), the Vite our timing harness uses. It has moved bundled dev to
  the pull protocol; see "rolldown-canary" below. Line numbers without a branch are main's.
- Dunqing/rolldown `feat/dev-module-runner` `ea1598b8`: `crates/rolldown_plugin_hmr/src/runtime/module-runner.js` and
  `internal-docs/module-runner/design.md`.

Every claim below comes from reading that code. Nothing here was run or timed. Anything not checked is marked
**unverified**.

## How Vite's path works (`a94217f5`)

**Opt-in, per environment.** During `serve`, `isBundled` defaults to `true` only for the client environment, and only
with `experimental.bundledDev` (`node/config.ts:1035-1036`). An SSR environment needs `environments.ssr.isBundled:
true`, as `playground/ssr-bundled-dev/vite.config.ts` sets. Then the environment gets a `BundledDev`
(`node/server/environment.ts:133-139`), and `createServerModuleRunner` passes `rolldownRuntime: isBundled`
(`node/ssr/runtime/serverModuleRunner.ts:156`).

**Server: a build of the configured inputs, served as chunks.**

- `BundledDev` runs Rolldown's `dev()` on `build.rolldownOptions.input` (`node/server/bundledDev.ts:202`) with
  `devMode: { lazy: true, implement: '' }` (`:523-529`). With an empty input it skips the build (`:136-138`).
- Fetches wait for the initial build (`node/ssr/fetchModule.ts:146`).
- A fetch with no importer must name an entry of `rolldownOptions.input`, or it throws "Entrypoint ... was not defined
  in the config" (`fetchModule.ts:194-209`). A relative import from a chunk names another output chunk (`:210-218`).
- The response is the whole output chunk from `memoryFiles` (`:221`), run through Vite's `ssrTransform` afterwards
  (`:254`). A TODO there says Rolldown should do this itself (`output.format = 'module-runner'`, rolldown/rolldown#8376).
- A lazy `import()` goes to `/@vite/lazy?id=...&clientId=...` (`module-runner/runner.ts:531-536`), which calls
  `DevEngine.compileEntry(moduleId, clientId)` (`bundledDev.ts:384-397`). Its output also goes through `ssrTransform`
  (`fetchModule.ts:166`).
- A bare import is externalized with the server's `tryNodeResolve` from the importer, one fetch per specifier
  (`fetchModule.ts:55-93`).

**Runner: Vite's `ModuleRunner` with Rolldown's `DevRuntime` inside.**

- With `rolldownRuntime`, the runner creates its own `DevRuntime` subclass (`runner.ts:81-83`, `:517-545`). Each chunk
  runs through Vite's evaluator with `__rolldown_runtime__` in its context (`:505`).
- `import()` returns `DevRuntime.loadExports(rolldownModuleId)` when the entry has run (`runner.ts:146-167`). The server
  derives `rolldownModuleId` from the entry's facade id (`fetchModule.ts:244-247`).
- Externals load through Vite's evaluator and are then registered in the runtime (`runner.ts:446-452`).
- The runner registers itself with the engine as a client (`vite:client-connected` with the runtime's `clientId`,
  `runner.ts:124-131`). The server calls `devEngine.registerClient` (`bundledDev.ts:156-161`) and keeps a client map.
- HMR goes through `BundledDevHMRClient` (`shared/bundledDevHmr.ts`; `runner.ts:94-113`).

**Rolldown API used.** `dev()`, `registerClient`, `removeClient`, `compileEntry`, and build output. No `renderPatch`
(grep of `packages/vite/src`). Vite main pins `rolldown: ~1.4.0` (`packages/vite/package.json:75`); the fork is on
v1.5.0 plus the pull protocol (#11944).

## rolldown-canary (`833c1f0`): already on the pull protocol

- No `registerClient` or `compileEntry` left in `packages/vite/src` (grep). `BundledDev.renderPatch(query)` resolves
  the client's have-query and calls `devEngine.renderPatch(have)` (`node/server/bundledDev.ts:395-410`).
- The runner's `ViteDevRuntime` overrides `importPatch` (`module-runner/runner.ts:608-609`), so lazy `import()`s and
  HMR patches fetch `/<patch file>?<have-query>`, which `fetchModule` serves through `bundledDev.renderPatch`
  (`node/ssr/fetchModule.ts:153-170`). The engine keeps no graph state per runner.
- Vite still registers each runner (`vite:client-connected`, `runner.ts:141-150`), now only so the server can send it
  HMR pushes, build errors and reloads; it keeps a client map and a `HaveQueryStore` for queries sent in a POST body
  (`bundledDev.ts:123`).
- Unchanged from main: fetches wait for the initial build (`fetchModule.ts:147`); an entry must be in
  `rolldownOptions.input` (`:177-192`, message at `:186`); entry and chunk fetches return whole output chunks from
  `memoryFiles` (`:204`) rewritten with `ssrTransform` (`:240`, `:273`; the rolldown#8376 TODO at `:237`); bare imports
  resolve on the server with `tryNodeResolve` (`:67-94`); the runner caches by URL (`runner.ts:366`); `DevRuntime` is
  a private class inside the runner (`runner.ts:597`).
- `package.json` declares `rolldown: ~1.3.4` (`:75`); the branch runs against a linked Rolldown build.

## Round trips per test file

Counted from the code above. Not measured.

| Step                                      | Vite bundled SSR (main `a94217f5`; canary `833c1f0` where noted)                       | Rolldown module runner (`ea1598b8`)                                             |
| ----------------------------------------- | -------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------- |
| Before the first test file                | a build of every input                                                                 | none (the host's entry can be empty)                                            |
| A test file's static graph                | 1 fetch for its entry chunk, plus 1 per shared chunk it imports (first use per runner) | 1 pull (`renderModuleRunnerEntry`) with every module the runner lacks           |
| Each external specifier                   | 1 fetch (server-side resolve, then a native import)                                    | 0 round trips: resolved in the runner from the importer's file (`importNative`) |
| Each `import()`, incl. `vi.mock` hoisting | main: 1 fetch to `/@vite/lazy` (`compileEntry`); canary: 1 pull (`renderPatch`)        | 1 pull (`renderPatch`)                                                          |
| A computed `import(x)`                    | **unverified**                                                                         | 1 call to `resolveDynamicImport`, plus a pull the first time                    |
| A test file not in `input`                | error (`fetchModule.ts:194-209`)                                                       | added to the graph on its first import                                          |

Vite's path is already far below the classic runner's one fetch per source module, since a chunk holds many modules.
How many chunks and externals a real test file touches there was not measured.

## What the Rolldown runner does differently

1. **Direct pulls, no state per runner on the server.** The runner sends what it holds with every pull (`renderPatch`,
   design.md "Transport"). Vite main registers each runner as a client and calls `compileEntry` per client id. **Not a
   difference on rolldown-canary**, which pulls with `renderPatch` too; it keeps only a client map for pushes. What
   remains is how the first graph arrives: canary fetches output chunks, the fork pulls the file's graph.
2. **Test files join the graph on demand.** `renderModuleRunnerEntry(file, query)` is host-only (design.md principle
   6). Vite's path needs every file it serves as an entry in `rolldownOptions.input` before the build starts (main
   and canary).
3. **Payloads made for a server by Rolldown.** `devMode.moduleRunner` renders externals, `import.meta` and
   `require`/`__filename`/`__dirname` per module (principles 2, 4, 8). Vite gets browser-style chunks and rewrites them
   with `ssrTransform` (the rolldown#8376 TODO; main and canary).
4. **Externals keyed by the copy each importer gets** (`id` / `<id>\0<dir>`, principle 2). Vite's runner caches modules
   by URL (main `runner.ts:308-326`, canary `:366`). Whether two copies of one package resolved from two directories stay apart there:
   **unverified**.
5. **Hooks a mocker needs on module granularity.** Every module, bundled or external, goes through
   `initModule`/`loadExports` of a public class that a test runner subclasses, with `beforeRun`, `reset()` and
   configurable export getters (principle 5). In Vite's path the `DevRuntime` is a private class inside the runner
   (main `runner.ts:517-545`, canary `:597`), and Vite's own module hooks see chunk URLs, not source modules. So `vi.mock` of a module that
   sits inside a chunk would not be caught by Vitest's current interception. Inference from the code; **not tested**.

## What Vitest would gain or lose on each path

Vite's bundled SSR path:

- Gains: stays on Vite's `ModuleRunner`, which `VitestModuleRunner` already extends, so Vite's transport, evaluator,
  `import.meta` and HMR come for free. Chunk fetches cut round trips against classic.
- Loses: every test file must be an input before the first test runs, and a full build runs first. Mocks need Vitest
  to reach into a runtime it doesn't own, at chunk granularity. One fetch per external specifier. On main, the server
  keeps graph state per worker; on canary it doesn't.

Rolldown's runner:

- Gains: one pull per graph, no build or entry list up front, module-level hooks for mocks, no server state per
  worker. Numbers in rolldown.md "Results".
- Loses: a second runner class beside Vite's, so Vitest wires Vite's interceptor, `createNodeImportMeta` and error
  frames to it (vitest.md items 4 and 7). No HMR for the runner in Vitest yet (watch mode not done). It depends on
  `devMode.moduleRunner` in Rolldown.

## Could the two converge?

Yes, in steps that don't block each other:

1. **Rolldown renders server payloads.** `devMode.moduleRunner` is the `output.format = 'module-runner'` that Vite's
   TODO asks for (rolldown#8376). Vite could drop its post-build `ssrTransform` for bundled environments once it uses
   it. Needs: the payload's registry calls (`loadExternal`, `importMeta`, `commonJsGlobal`) served by Vite's runner,
   which already holds a `DevRuntime`.
2. **Vite's runner pulls its entries too.** rolldown-canary already pulls lazy imports and HMR patches with
   `renderPatch`, so half of this step is done there. What's left is the entry: call `renderModuleRunnerEntry` instead
   of fetching output chunks. That removes the input list and the build before the first fetch, and Vite's SSR would
   get one pull per graph. Needs: Vite to take a Rolldown release with `renderModuleRunnerEntry` (canary declares
   `~1.3.4` and runs a linked build; main pins `~1.4.0` and is still on `compileEntry`), and a decision on what
   `EvaluatedModules` (Vite's per-URL cache, which Vitest reads) holds when modules live in the Rolldown registry.
3. **One runner class.** After 2, Vite's `ModuleRunner` in bundled mode and Rolldown's `ModuleRunner` do the same job.
   Either Vite's subclasses Rolldown's, or Rolldown's stays a thin reference runner for hosts without Vite. Not
   designed; the drafts don't propose it.

The Rolldown proposal is step 1 plus the engine API for step 2, with a standalone runner to prove them. It doesn't
compete with Vite's path: Vite's path is the natural consumer.

## Not measured

No timing of Vite's bundled SSR path under Vitest exists. A fair comparison needs Vitest's node environment on
`isBundled: true` with every test file in `rolldownOptions.input`, plus enough of a mock bridge to pass the
svelte.dev and nuxt suites. That is likely 1–2 days, most of it the inputs and mocks, before any timing; the timing
harness itself (perf/render-reuse) can be reused.
