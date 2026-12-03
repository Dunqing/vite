# Rolldown module runner prototype

Four commits on rolldown/rolldown `cabdc773`, local branch `feat/dev-module-runner` (`980aae23` the runner, `0f1a2435` payload source maps, `6d3d9d05` the `beforeRun` hook for mocks, `6da4dc46` lazy evaluation). Vitest integration and benchmark: `bench-data/vitest-rolldown-module-runner`. The design is in `internal-docs/module-runner/design.md` in the commits. Apply them with:

```sh
git -C <rolldown checkout> checkout -b feat/dev-module-runner cabdc773
git -C <rolldown checkout> am <this dir>/000*.patch
```

The commits add `experimental.devMode.moduleRunner` (lazy chunks rendered for a server runtime) and `rolldown/experimental/module-runner` (`ModuleRunner`). Tests: `packages/rolldown/tests/dev/dev-module-runner.test.ts` (2 tests, passing). They cover one payload per graph, payload source maps, per-module `import.meta`, externals through the registry, `reset()`, and a subclass that mocks a bundled module and `node:fs`, with `importActual`. The existing dev tests (59) and Rust `hmr`/lazy/dev-mode integration tests pass. Run the Rust tests with `RUST_BACKTRACE=0`: this environment sets `full`, which adds backtraces to 5 HMR error snapshots.
