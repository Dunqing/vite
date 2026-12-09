# N (Rolldown module runner) on nuxt `unit`: failing files at the checkpoint

Run `t6` (2026-12-09): nuxt/nuxt 5616c735, Vitest 5.1.2 with `scripts/patch-vitest5-rolldown-module-runner.mjs`,
Vite Dunqing/vite b0fee68 + ssr chunk cache diff, rolldown/rolldown cabdc773 + the 4 prototype patches (release binding).
`vitest run --project unit --maxWorkers=4 --no-fsModuleCache`. Log: `trial/t6-N.log`.

- C (classic, same builds): 326 passed, 1 skipped (327); 4900 tests passed (`trial/t1-C.log`).
- N: 29 failed, 297 passed, 1 skipped (327); 122 tests failed, 4748 passed.

## Failing files by cause

### A. Unresolvable mocked virtual modules (12): the build fails; waiting for the externals fix

Rolldown builds the graph of a mocked module's original; its `#internal/...`/`#nitro/...` virtual imports don't resolve.

- nitro-server: cache, dev-errors-plugin, dev-server-logs, error-channel, error-channel-handler, error-handler,
  island-prerender, nitro-v2-compat, renderer-options, runtime-config
- nuxt: prerender-plugin, use-cookie-streaming

### B. Non-literal `import()` resolves from the payload, not from the module (11)

`import(specifier)` with a computed specifier stays a native import inside the payload, so Node resolves it from the
payload's location (`<root>/dist/lazy_compile_N.js`, `<root>/__rolldown_module_runner__.js`), not from the source module.
Packages only installed for a workspace package (`@nuxt/vite-builder`, `unstorage`, `oxc-parser`/`rolldown/utils`)
are then not found, package `imports` (`#app...`) resolve against the wrong package, and native imports skip Vite's
transforms (TS under node_modules, CJS interop).

- kit: internal-esm (NUXT_B8022 parser), module (NUXT_B8016 CJS interop of `import(src)`)
- nitro-server: auto-imports, compat, server (NUXT_B8022), legacy-storage (NUXT_B9016 `unstorage` drivers)
- nuxt: builder, cache (NUXT_B1017 `@nuxt/vite-builder`), server-parity (NUXT_B8022), manifest (`#app...` package import)
- ui-templates: templates (native import of a generated `.ts` under node_modules)

### C. `vi.spyOn` on a module namespace (3)

Rolldown's namespace objects have non-configurable getters; Vite's SSR runner makes exports configurable, which
`vi.spyOn(ns, 'x')` needs. kit: components, ignore, runtime-config.

### D. Not diagnosed (3)

- nitro-server/nitro-config: `vi.spyOn(nitroBuildDiagnostics, 'NUXT_B9008')` not called
- nitro-server/public-assets: the mocked `@nuxt/kit/internal` (with `importOriginal`) not seen by `loadNuxt`
- nuxt/perf: `expected 'cpu' to be 'lower-bound'`

## Fixed in the Vitest 5.1.2 port (in this directory's scripts)

1. Setup files of the ssr project go through the test file's runner (they are entries too); the classic runner can't
   fetch from a bundled environment (`Entrypoint '/test/setup-env.ts' was not defined`). Before: 327/327 failed.
2. Files of other Vite environments (`@vitest-environment happy-dom` → `client`) stay on the classic runner.
3. `import('<external>')` (the hoisted imports of a test file) looks the mock up (`importExternal`); `beforeRun`
   alone missed it.
4. Vitest's `resolve` RPC applies `resolve.alias` for a bundled environment: Vite runs the alias as a native Rolldown
   plugin there, which the JS plugin container skips, so `vi.mock('#nuxt-compat/flags')` registered the raw specifier.
5. `vi.importActual`/`importMock` of an external not loaded yet, or a builtin named without `node:`.

## Rerun on the fix build (t8)

Rolldown: cabdc773 + patches 0001–0005 (= Dunqing/rolldown feat/dev-module-runner a2d652a8), release binding.
Vitest side: A's last-resort external resolveId, absolute `vi.mock` paths and externalErrors handling (e6e59411b),
ported to `scripts/`. Log: `trial/t8-N.log`.

N: 18 failed, 308 passed, 1 skipped (327); 104 tests failed, 4791 passed (4910, as C).

- A (unresolvable mocked modules): 10 of 12 clear. Left (2): nuxt prerender-plugin, use-cookie-streaming. A mocked
  module's original (`src/app/composables/ssr.ts`) imports `#build/fetch`; Vite's package-`imports` resolver _throws_
  `Missing "#build/fetch" specifier in "nuxt" package` instead of returning null, so the last-resort resolveId never runs.
- B (non-literal `import()` is native): 13 = the 11 above + nitro-server nitro-config and public-assets. Both load
  `@nuxt/nitro-server` through nuxt's `loadServerBuilder` (`import(pathToFileURL(resolved).href)`), so the code under
  test is a native instance: the test's `vi.spyOn(nitroBuildDiagnostics, …)` and its `@nuxt/kit/internal` mock never
  reach it.
- C (`vi.spyOn` on a namespace): 3, unchanged.
- D: none left. error-handler and perf were bugs in the Vitest-side port, now fixed:
  - error-handler: `importOriginal` in one mock factory ran the actual module's dependencies before a later mock in the
    same `beforeRun` batch existed, so `renderer-config.ts` ran unmocked and its mock was skipped. `actual()` now
    creates the mocks of the subgraph it runs first (Vitest's mocker checks mocks on every request).
  - perf: `vi.resetModules()` + `vi.doMock('node:async_hooks')`: `reset()` kept externals registered, so the doMock
    never applied. `reset()` now re-registers externals on next use (the loaded namespaces stay).
