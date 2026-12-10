# Handoff: Rolldown module runner for Vitest (2026-12-03)

From session `👑 vite runner prefetch` (session_018ogydcJSiUjWvXWeU6YvEr). That session is at lineage depth 8, the limit, so it cannot start worker sessions. The coordinator that takes over should be a session the user started directly, for example one on Dunqing/rolldown.

## Goal

Rolldown exports a module runner that does what vitest-dev/vitest#12149 does (one fetch per graph, Rolldown doing the linking and analysis, lazy evaluation), so Vitest can use it instead of a JS re-implementation.

## Update 2026-12-09 (coordinator session_018ogydaytUoHgQP5XiexKWm)

Tasks A and B below are done; the State and Open tasks sections are the 2026-12-03 view.

- Rolldown: Dunqing/rolldown `feat/dev-module-runner` = `1f268ae3` (cabdc773 + 0001–0009, also saved here as patches). 0005: failed externals replaced by mocks; 0006/0008: computed `import()` resolved from the importer (needs the `resolveDynamicImport` transport); 0007: configurable namespace exports; 0009: computed `import()` waits for top-level await.
- Vitest side (4.1.8 in `bench-data/vitest-rolldown-module-runner/scripts`, 5.1.2 in `bench-data/vitest-nuxt-module-runner/scripts`): last-resort external resolveId, throwing `#` package imports to externals, absolute `vi.mock` paths, `resolveDynamicImport` RPC, CJS external interop via Vitest's `runExternalModule`.
- Nuxt `unit` (bench-data/vitest-nuxt-module-runner/README.md): N load/file −13% vs classic (278 → 243 ms), wall unchanged, not ahead of the prefetch (P). Timed on 0001–0007, 323 files. On 0001–0009, N passes the full suite like classic (326 + 1 skipped).
- Decisions: DECISIONS.md.
- Open items: a deferred throwing doMock factory can run twice (nuxt harness); concurrent `import()` of one mocked external can run an async factory twice; externals load from the project root, not the importer's package; TLA edge cases listed in 0009's notes (immediate rejection also reported unhandled, dependency TLA not awaited, `reset()` during TLA); `beforeRun` gets no static externals.

- vitest#12149 (`lazyImports`, 4e8041b) on the same harness (bench-data/vitest-12149/, all sides on #12149's Vitest, Node 24): svelte.dev load/file C 1008, V 836, P 671, N 447 ms (N fastest 5/5 rounds); nuxt C 223, V 178, P 193, N 220 ms (V lowest; N no gain). V fails 20 nuxt files that pass on classic (strict ESM link errors on incomplete mocks, `import` condition for vue-router, namespace `default` key, CJS interop). Open: N's −13% on nuxt in the 5.1.2/Node 22 run (278 → 243) is gone here (223 → 220) because classic got faster; not investigated.

- Per-file compile cost on nuxt (2026-12-10; INVESTIGATION.md, PRESCAN.md, bench/RENDER-REUSE.md, PARALLEL-CLONE.md under bench-data/vitest-12149/nuxt and prototypes/rolldown-module-runner/bench): no fixed per-client cost; per file, lock wait ~9 ms and render ~18 ms. Landed only the parallel AST clone (0010, feat/dev-module-runner a0cb2b9c): −23% compile locally, −7% server time per payload on nuxt, load change within noise. Not built: lock redesign (est. 3–9 ms/file), per-module render cache (est. 10–13 ms/file, 60–180 MB), source maps on demand. Measurement-only branch: Dunqing/rolldown wip/dev-module-runner-lock-timing.

Gotchas (facts as of 2026-12-09):

- A session resume reruns setup, which resets Vite's `node_modules/rolldown` symlink to npm rolldown 1.3.4; N then fails with "Cannot use import statement outside a module". Relink before each N run.
- `git pull --rebase` rewrites the committer: export GIT_COMMITTER_* too, or the commit shows the agent as committer (1fe5491).
- Rolldown wraps errors thrown inside `this.resolve`; the resolver's message is in `error.cause`.
- svelte.dev: generate the template JSON first, or 6 extra tests fail on both sides.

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
