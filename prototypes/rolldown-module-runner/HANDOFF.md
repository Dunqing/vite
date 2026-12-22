# Handoff: Rolldown module runner for Vitest (2026-12-03)

From session `👑 vite runner prefetch` (session_018ogydcJSiUjWvXWeU6YvEr). That session is at lineage depth 8, the limit, so it cannot start worker sessions. The coordinator that takes over should be a session the user started directly, for example one on Dunqing/rolldown.

## Goal

Rolldown exports a module runner that does what vitest-dev/vitest#12149 does (one fetch per graph, Rolldown doing the linking and analysis, lazy evaluation), so Vitest can use it instead of a JS re-implementation.

## Update 2026-12-22 (coordinator session_018ogydZPhPqkUByTpghXbRu)

This section supersedes the older ones where they disagree.

- Dunqing/rolldown `feat/dev-module-runner` = 61f68d34: 15 commits on rolldown main 7354b4bb. Rebased from ea1598b8; `lazyEvaluation` removed.
- Harness: payload files (20d1f54b, `RMR_PAYLOAD_FILES=0` turns them off) and line maps (694bdb9a, `RMR_LINE_MAPS=0`).
- Results: upstream/perf/rebased-2026-12/ (benchmark, nuxt-test-time, nuxt-vs-lazyimports, payload-files). svelte.dev: about 2x faster load than `lazyImports`. nuxt: load still about 10 ms/file behind it, no end-to-end gain over classic.
- Compatibility: the same 10 runner-only files. Top-level await of a static dependency is a known limit (upstream/TLA-OPTIONS.md).
- Upstream drafts are current and ready to share with the team. Nothing is posted.
- Open: public venue (Rolldown issue first, then Vitest); payload files in or out of a first Vitest PR (recommendation: out); before a Vitest PR, the top-level await fix and the harness's live `process.env` read in getImporter.
- No live workers. No scheduled check-in.
- Branches for the user to delete later on Dunqing/rolldown, in addition to those listed below: `wip/dev-module-runner-pre-rebase-ea1598b8`, `wip/dev-module-runner-with-lazy-evaluation`.

## Update 2026-12-11 (coordinator session_018ogydZPhPqkUByTpghXbRu)

This section supersedes the older ones where they disagree.

- Dunqing/rolldown `feat/dev-module-runner` = ea1598b8 (16 commits): the lock fix 0016 landed as its own commit (user: "keep it as a sepreate commit now"). It measured within noise of e5bb04d4.
- `globalThisAsTopLevelThis` is dropped from the upstream proposal (user: "drop it"); its code stays on the branch.
- Upstream drafts refreshed for team sharing (wip 651d96c6): ea1598b8, e5bb04d4 numbers with plain side names, option dropped. No team summary (user: "no").
- Workers: session_018ogydaiJND869BWsJzFQQc (draft refresh) is done; archive once it has been idle 30+ min. A new worker is rerunning the three compat suites on ea1598b8 with `globalThisAsTopLevelThis` off, to replace the inferred "10th N-only file" in the drafts with a measured count.
- Still open: lock redesign (recommendation: don't build); public venue (Rolldown issue first; Vitest issue first).
- render-reuse worker session_018ogydYG4jU4ZaRrrDvN1XX is archived.

## Update 2026-12-10 evening (coordinator rotation from session_018ogydaL6ddgp3fjzYmWSAW)

This section supersedes the older ones where they disagree. Decisions of the day are in DECISIONS.md.

### Landed

- Dunqing/rolldown `feat/dev-module-runner` = e5bb04d4: 5c4ad564 + 4d376e79 (externals keyed by the copy each importer gets) + e5bb04d4 (renderModuleRunnerEntry adds a file the graph lacks; host-only). Patches 0014-0016 and NOTES.md under `rebased/`.
- Vitest harness `bench-data/vitest-compat/scripts-pull/` at 1489dca78: empty runner entry by default (`ROLLDOWN_ENTRY_ALL_TESTS=1` restores the all-test-files entry). Compat unchanged: the same 9 N-only files.
- Upstream drafts (nothing posted): `upstream/` rolldown.md (issue-or-PR body), vitest.md (outline for the user to write up; Vitest's AI policy), vite-tdz.md (the user's later proposal to remove Vite's SSR try/catch), README.md (venues, stack layering, deferred-API recommendations). lazyEvaluation is left out. The drafts' numbers are on 5c4ad564; refresh them from upstream/perf/render-reuse/ (e5bb04d4, empty entry) before posting.

### Performance (latest table: upstream/perf/render-reuse/, Rolldown e5bb04d4 release, Vite 833c1f0, Vitest #12149 4e8041b, runner config 1489dca78, empty entry)

- nuxt load ms/file: C 215, C2 212, V 167, N 178. N-C -36 every round; N-V +12 every round. Wall: no side beyond A/A. Main-process peak RSS: C 780, V 788, N 857 MB.
- svelte.dev load ms/file: C 1114, C2 1116, V 846, N 481. Wall s: C 10.48, V 9.03, N 7.54.
- The machine was slower than in upstream/perf/nuxt and svelte.dev (5c4ad564); compare within one table. N/C ratios are about the same.
- nuxt breakdown: the render cache (rolldown#11953, already on main) serves 93.6% of factories, 0 evictions, ~38.5 MB; render ~5 ms/file. Lock hold ~29 ms/file, mostly first-visit scans (Vite plugin transforms, 22-23 ms). Lock wait 5.5-9 ms. So N trails V on nuxt by ~12 ms and render reuse cannot close it.
- Lock fix ea1598b8 (renderModuleRunnerEntry reads options without the lock): gated, no measured gain. Lock redesign (scans outside the lock): design note only, upstream/perf/render-reuse/LOCK-DESIGN.md, 600-1,200 lines for 3-7 ms/file at most; the worker recommends not building it.

### Open decisions for the user

1. Land ea1598b8 on feat/dev-module-runner, or drop it. The worker's fast-forward push was refused by its permission check; the user must approve in session_018ogydYG4jU4ZaRrrDvN1XX or push it.
2. Lock redesign: build or not (recommendation: not).
3. Venue: Rolldown issue first (Rolldown's contribution guide asks for an issue before new public APIs) or a draft PR stack; Vitest issue first. The user said "Let me check locally first".
4. Framing of `commonJsGlobalsInEsm` (proposed: migration aid) and `globalThisAsTopLevelThis` (proposed: drop). `uninitializedExportsAsUndefined` is decided: a temporary shim, with removal proposed later.

### Workers

- session_018ogydYG4jU4ZaRrrDvN1XX (render reuse / lock fix) is done, waiting only on decision 1. Archive it once that is settled and it has been idle 30+ min. No other live workers.

### Branches for the user to delete later

- Dunqing/rolldown `wip/dev-module-runner-render-reuse`, `wip/dev-module-runner-render-reuse-on-e5bb04d4`, `wip/dev-module-runner-pull`, `wip/dev-module-runner-lock-timing`;
- this wip branch, once both sessions are done.

### Gotchas (dated 2026-12-10)

- rounds-svelte needs `FILES=svelte-timed-files.txt`, or 2 untimed svelte.dev files fail on every side.
- The RSS sampler must match `vitest[^ ]* run --`, because `--config` precedes `--project`.
- A worker's push to a shared branch can be refused by the auto-mode permission check even after its gate passes; the user approves in that worker's session.

## Update 2026-12-10 (coordinator rotation from session_018ogydaytUoHgQP5XiexKWm)

This section supersedes the older ones where they disagree. Benchmark numbers below and in the 2026-12-09 section were measured on the old protocol (Rolldown cabdc773, 1f268ae3, 5bf932d3). Nothing has been timed on the current tip.

### Landed

- Dunqing/rolldown `feat/dev-module-runner` = 5c4ad564: 13 commits on rolldown/rolldown main 8f03933d (v1.5.0).
  - 0001–0011 are ported to main's pull protocol (eec006d6): host-only `DevEngine.renderModuleRunnerEntry(file, query)`; the runner pulls through renderPatch with its own have-set; there is no per-client server state.
  - 0012 compatibility (239acd86): externals resolve from their importer; `require`/`__filename`/`__dirname` (option `commonJsGlobalsInEsm`); option `uninitializedExportsAsUndefined`.
  - 0013 (5c4ad564): option `globalThisAsTopLevelThis`; import() waits for pending TLA.
  - Patches and per-commit notes with open items: `rebased/` and `rebased/NOTES.md`.
- On this branch (tip c437e4d):
  - the Vitest-side harness for the pull protocol: `bench-data/vitest-compat/scripts-pull/`, plus `scripts-pull/fixture.sh` for the mock fixture (10 files / 15 tests);
  - results: `bench-data/vitest-compat/PULL-RESULTS.md`, `pull-mock/`;
  - `pull-fix5/MOCK-PLAN.md`: the mock fixes as built, under "Build status", with the known limitations. All mock fixes are Vitest-side.
- Harness builds: Vite rolldown-canary 833c1f0, Vitest #12149 4e8041b, Rolldown 5c4ad564 with the release binding.

### Compatibility (C vs N on Vitest unit, Vite unit, vuejs/core)

N-only failing files went from 97 (sweep, old protocol) to 94 (pull baseline), 26, 21, and now 9. None of the 9 are mocks:

- bundled-dev plugin pipeline: import-client, imports, web-worker-mock, web-worker-node, Vite worker.spec;
- CJS interop: interop, module, inlined;
- Function#toString whitespace: Vite import.spec.

No file passes under N and fails under C. User decisions are in DECISIONS.md.

### Workers

- session_018ogydYvx4hGzyFUQesW1nA (mock fixes) is done. Archive it once idle 30+ min. No other live workers.

### Next (user's choice 2026-12-10: "Draft upstream proposal")

Start one worker to draft the upstream proposal text for review. It posts nothing, and opens no PRs, issues or comments. Brief points:

- Drafts:
  - Rolldown: the module runner feature on top of the pull protocol, with its API, design and options;
  - Vitest: the integration with the runner, what changes Vitest-side, and the mock and compat work in scripts-pull.
- Sources:
  - rebased/NOTES.md, PULL-RESULTS.md, MOCK-PLAN.md, DECISIONS.md;
  - the benchmark READMEs under bench-data/vitest-12149/ and bench-data/vitest-rolldown-module-runner/;
  - the user's other session's handoff/ files and vitejs/vite#24373, for alignment.
- Performance claims must be measured on the proposed code. Rerun the svelte.dev and nuxt timing harnesses (C, C2, N, plus V if cheap) on Rolldown 5c4ad564 with the pull harness, and state the commit and build for every number. Old-protocol numbers may only appear labeled as such.
- State the known gaps: the 9 files, MOCK-PLAN limitations, and the NOTES.md open items.
- Use `writing-commits-and-prs`. Output goes under `prototypes/rolldown-module-runner/upstream/` on this branch.
- Ask the user, via the coordinator, where each proposal should go (PR vs discussion/issue) before final wording.

### Gotchas (dated 2026-12-10)

- A setup or resume resets Vite's node_modules/rolldown symlink to npm rolldown. Relink it before N runs.
- Copy packages/rolldown/src/*.node into dist/ after each binding build.
- `just` and Vite's `pnpm run build` can't launch pnpm in cloud sessions:
  - for Rolldown, run `pnpm run build-node` and `node_modules/.bin/oxnode ./build-binding.ts --release`;
  - for Vite, run `./node_modules/.bin/rolldown --config rolldown.config.ts` in packages/vite.
- The napi CLI regenerates binding.cjs and the wasi glue differently from CI. Commit only binding.d.cts.
- rolldown/rolldown can't be attached next to Dunqing/rolldown; fetch it over https.
- There's no setup script for the harness workspace (/home/user/w). Each suite's vitest.compat.config.ts imports scripts/runner-config.mjs; point it at scripts-pull/.
- vuejs/core's e2e projects are dropped, because @vitest/browser-playwright 4.1.12 crashes config resolution under Vitest 5.2.
- Running test suites alongside cargo builds caused one load flake. Rerun a lone failure by itself.
- Two briefs sent through create_session's prompt were lost once. Ask workers for a one-line start message, and resend the brief if none arrives.
- Commit identity: set GIT_AUTHOR_*/GIT_COMMITTER_* inline on every committing git command, pull --rebase included. Use git add for new files.

### Branches for the user to delete later

- Dunqing/rolldown `wip/dev-module-runner-pull` (same SHA as an older feat tip);
- Dunqing/rolldown `wip/dev-module-runner-lock-timing`;
- this wip branch, which is shared with the user's other session, once both are done.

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

### Gotchas (dated 2026-12-10, from the upstream-drafts worker)

- svelte.dev's package.json uses the object form of `packageManager`; the global pnpm shim then runs pnpm 10.28 and rewrites the lockfile. Install with pnpm 12.23.0 directly.
- nuxt's globalSetup runs `nuxt prepare` on all 58 fixtures at once and was killed for lack of memory (15 GB). Prepare them one at a time first.
- Rolldown: run `build-binding.ts --release` before `pnpm run build-node` (build-node needs the binding).
- The harness's old line-regex CommonJS check bundled typescript.js and hid N's gain on svelte.dev; scripts-pull/runner-config.mjs uses es-module-lexer since 6c2de10f.
- (from the externals/entry and render-reuse workers) `NAPI_RS_NATIVE_LIBRARY_PATH` also redirects nuxt's own napi packages (oxc-parser) to Rolldown's binding, and 12 nuxt files fail with "Unexpected discriminant". Copy the `.node` into `dist/` per side instead.
- The fixture config `vitest.compat.config.mjs` for the mock fixture was missing from the docs; the externals/entry worker recreated it (see bench-data/vitest-compat/pull-entry/).
- Since 1489dca78 the scripts-pull harness uses an empty runner entry (Rolldown adds each test file on first import, rolldown e5bb04d4); `ROLLDOWN_ENTRY_ALL_TESTS=1` restores the generated all-test-files entry.
