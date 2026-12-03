# Rolldown module runner prototype

One commit (`980aae23` locally) on rolldown/rolldown `cabdc773`, local branch `feat/dev-module-runner`. Vitest integration and benchmark: `bench-data/vitest-rolldown-module-runner`. The design is in the commit's `internal-docs/module-runner/design.md`. Apply it with:

```sh
git -C <rolldown checkout> checkout -b feat/dev-module-runner cabdc773
git -C <rolldown checkout> am <this dir>/0001-*.patch
```

The commit adds `experimental.devMode.moduleRunner` (lazy chunks rendered for a server runtime) and `rolldown/experimental/module-runner` (`ModuleRunner`). Tests: `packages/rolldown/tests/dev/dev-module-runner.test.ts` (2 tests, passing). They cover one payload per graph, per-module `import.meta`, externals through the registry, `reset()`, and a subclass that mocks a bundled module and `node:fs`, with `importActual`. The existing dev tests (59) and Rust `hmr`/lazy/dev-mode integration tests pass. Run the Rust tests with `RUST_BACKTRACE=0`: this environment sets `full`, which adds backtraces to 5 HMR error snapshots.
