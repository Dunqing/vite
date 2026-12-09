# Handoff: Rolldown module runner for Vitest (2026-12-03)

From session `👑 vite runner prefetch` (session_018ogydcJSiUjWvXWeU6YvEr). That session is at lineage depth 8, the limit, so it cannot start worker sessions. The coordinator that takes over should be a session the user started directly, for example one on Dunqing/rolldown.

## Goal

Rolldown exports a module runner that does what vitest-dev/vitest#12149 does (one fetch per graph, Rolldown doing the linking and analysis, lazy evaluation), so Vitest can use it instead of a JS re-implementation.

## State (all on Dunqing/vite `wip/module-runner-reuse-prototype-data`)

- `prototypes/rolldown-module-runner/`: 4 patches on rolldown/rolldown `cabdc773` (apply with `git am`; README has the steps). Not pushed anywhere as a branch: Dunqing/rolldown could not be attached next to rolldown/rolldown in the old session.
  1. `experimental.devMode.moduleRunner` + `rolldown/experimental/module-runner` (`ModuleRunner`)
  2. payload source maps (`getSourceMap`)
  3. `beforeRun(ids)` hook for async mock preparation
  4. `experimental.devMode.lazyEvaluation`
  - `wip-unresolved-externals.diff`: unfinished, untested runner change for task A below.
- Design: `internal-docs/module-runner/design.md` in those patches.
- Vitest integration, harness and results: `bench-data/vitest-rolldown-module-runner/` (README, Vitest 4.1.8 patch, `scripts/`, `mock-fixture/`, `runs*/`).
- Results so far (svelte.dev Vitest suite, 4 vCPU):
  - module runner 312 ms load/file vs classic 886 (−65%), wall −38%, 5/5 rounds beyond A/A; also ahead of the runner prefetch in every round;
  - test results equal to classic;
  - lazy evaluation: no measurable gain (40 of 262 modules qualified).

## Open tasks (independent; good for two workers)

A. **Unresolved mocks and the `vi.mock` importer.** Done 2026-12-09: Dunqing/rolldown `feat/dev-module-runner` `a2d652a8` (`0005`), Vitest side in `bench-data/vitest-rolldown-module-runner` (README, "Modules that do not resolve").

- Runner: a failed `loadExternal` is recorded (`externalErrors`), and `initModule` throws it only if no mock replaced the module.
- Vitest config: a last-resort `resolveId` returns `{ id, external: true }`.
- Vitest transform: rewrites string-literal `vi.mock`/`doMock`/`unmock`/`doUnmock`/`importActual`/`importMock` paths to absolute paths with `this.resolve` and magic-string.
- Three fixture tests: an unresolvable mocked module; an unmocked missing import that still fails; a relative `vi.doMock` path in a helper module.
- Push the Rolldown branch `feat/dev-module-runner` to Dunqing/rolldown.
  B. **Mock-heavy benchmark: nuxt/nuxt 5616c735, `unit` project** (Vitest 5.1.2, 79 files using vi.mock).
- Set up as in `bench-data/vitest-pretransform/README.md` (prepare the fixtures one at a time).
- Port the Vitest patches to 5.1.2.
- Sides C, C2, P, N; warm-up plus 5 rotated rounds.
- Write only under `bench-data/vitest-nuxt-module-runner/`.
- Needs A for the mocks of unresolvable virtual modules.

Full worker briefs for A and B: `HANDOFF-briefs.md` next to this file.

## Gotchas (facts as of 2026-12-03)

- `just build-rolldown` fails to launch pnpm in cloud sessions. Run `pnpm run build-node` and `node_modules/.bin/oxnode ./build-binding.ts [--release]` in `packages/rolldown`.
- `RUST_BACKTRACE=full` in cloud sessions adds backtraces to 5 HMR error snapshots. Run the Rust tests with `RUST_BACKTRACE=0`.
- svelte.dev needs pnpm 12.23 and Node 24 (installed to a separate prefix; the global pnpm is 10.x).
- Vitest's `vi.mock` importer comes from an unmapped stack frame, so inside a payload it is the payload file (task A).
- Vite's bundled dev turns tree-shaking off, so side effects come from `stmt_infos` (lazy evaluation already handles this).
- Use a debug binding for test iterations (about 1 min incremental) and a release binding (about 4 min) for benchmarks.

## Constraints

- No PRs, issues or comments.
- Don't touch `feat/module-runner-prefetch`.
- The wip branch is append-only.
- Commit as Dunqing <dengqing0821@gmail.com>.
