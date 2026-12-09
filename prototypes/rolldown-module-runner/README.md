# Rolldown module runner prototype

Eight commits on rolldown/rolldown `cabdc773`, pushed as Dunqing/rolldown `feat/dev-module-runner` (`2f5fd8a7`): the runner, payload source maps, the `beforeRun` hook for mocks, lazy evaluation, `0005` (externals that fail to load are thrown only when they run unmocked; `importExternal` awaits `beforeRun`; a module whose body threw rethrows on later imports), `0006` (an `import()` with a specifier computed at runtime resolves from its importer through the server: `transport.resolveDynamicImport` / `DevEngine#resolveDynamicImport`), and `0007` (namespace exports are configurable getters, as in Vite's SSR, so `vi.spyOn` works), and `0008` (a test: a computed `import()` of an absolute path or `file:` URL loads the module the runner holds). `wip-unresolved-externals.diff` is the unfinished draft of `0005`, superseded by it. Vitest integration and benchmark: `bench-data/vitest-rolldown-module-runner` (its Vitest 4 patch has the `rolldownRunnerResolve` RPC for `0006`). The design is in `internal-docs/module-runner/design.md` in the commits. Fetch the branch, or apply the patches with:

```sh
git -C <rolldown checkout> checkout -b feat/dev-module-runner cabdc773
git -C <rolldown checkout> am <this dir>/000*.patch
```

The commits add `experimental.devMode.moduleRunner` (lazy chunks rendered for a server runtime) and `rolldown/experimental/module-runner` (`ModuleRunner`). Tests: `packages/rolldown/tests/dev/dev-module-runner.test.ts` (4 tests, passing). They cover one payload per graph, payload source maps, per-module `import.meta`, externals through the registry, `reset()`, and a subclass that mocks a bundled module and `node:fs`, with `importActual`. The existing dev tests (59) and Rust `hmr`/lazy/dev-mode integration tests pass. Run the Rust tests with `RUST_BACKTRACE=0`: this environment sets `full`, which adds backtraces to 5 HMR error snapshots.
