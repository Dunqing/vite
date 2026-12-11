# Upstream proposal drafts: Rolldown module runner and its Vitest integration

Drafts for review. Nothing here is posted.

| File                       | For               | Venue (recommended; the user decides)                                                                                                                                                                                               |
| -------------------------- | ----------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| [rolldown.md](rolldown.md) | rolldown/rolldown | Issue first, then a PR stack. Rolldown's contribution guide asks for an issue before a PR for new features and public APIs, and asks for AI usage to be disclosed.                                                                  |
| [vitest.md](vitest.md)     | vitest-dev/vitest | Issue (feature request) first. The Vitest side is a patch on built dist and overlaps #12149. Vitest's AI policy requires issue and PR text in the author's own voice, so this file is an outline to write up, not paste-ready text. |
| [vite-tdz.md](vite-tdz.md) | vitejs/vite       | Later, the user's proposal: remove the SSR transform's `undefined` fallback for uninitialized exports, then the runner's `uninitializedExportsAsUndefined`. Outline (Vite's AI policy also asks for the author's own words).        |
| [perf/](perf/)             | both              | Timing data behind every number in the drafts.                                                                                                                                                                                      |

Code: Dunqing/rolldown `feat/dev-module-runner` = `ea1598b8`, 16 commits on rolldown/rolldown main `8f03933d` (v1.5.0).
Vitest side: `bench-data/vitest-compat/scripts-pull/` on this branch (runner config `1489dca78`: empty entry).

Numbers in the drafts: Rolldown `e5bb04d4` release binding, Vite `rolldown-canary` `833c1f0`, Vitest #12149 `4e8041b`
plus the scripts-pull patch with an empty runner entry, measured 2026-12-10
([perf/render-reuse](perf/render-reuse/README.md)). `ea1598b8` is `e5bb04d4` plus `0016`, which was timed in the same
rounds and is within run-to-run noise of `e5bb04d4` on both suites, so these numbers stand for the current code.
[perf/svelte.dev](perf/svelte.dev/README.md) and [perf/nuxt](perf/nuxt/README.md) are an earlier run on `5c4ad564`
with the all-test-files entry; machine speed differed (classic nuxt 194 vs 215 ms/file), so don't mix the two.
Compatibility on `e5bb04d4` with the empty entry: the same 9 runner-only files as before
(`bench-data/vitest-compat/pull-entry/`).

Related: vitejs/vite#24373 (Vite module runner prefetch, the user's other line of work) is an open issue with no
comments yet. It speeds up Vite's classic runner without bundled dev, so the drafts present it as complementary.

## Relation to Vite's module runner

Vite main (`a94217f5`) already runs SSR on Rolldown's `DevRuntime` with `isBundled: true`, which is opt-in for
server environments: a `dev()` build of `rolldownOptions.input`, whole chunks per fetch run through Vite's
`ssrTransform`, `compileEntry` per registered client for lazy imports. Vite's `rolldown-canary` (`833c1f0`) has moved
lazy imports and HMR to `renderPatch`, so it keeps no graph state per runner either; the input list, the build first
and the transformed chunks remain there. The Rolldown runner instead adds test files on demand (no input list, no
build first), pulls one payload per graph, gets payloads
Rolldown renders for a server (what rolldown/rolldown#8376 asks for), and exposes per-module hooks for mocks. The
drafts present it as the engine API that Vite's bundled mode could adopt, not as a replacement. File:line references,
round trips per test file, what's unverified, and the convergence steps:
[VITE-RUNNER-COMPARISON.md](VITE-RUNNER-COMPARISON.md). Vite's bundled SSR path has not been timed under Vitest.

## Open design question: where the runner lives

(a) Keep the standalone `ModuleRunner` in Rolldown, as prototyped, or (b) move its environment-neutral parts into
`DevRuntime` and let Vite's `ModuleRunner` be the Node layer, with Vitest's mocks going through Vite. Split of
`module-runner.js` (`ea1598b8`): 280 lines neutral, 165 neutral but only for a server host, 415 Node-only, 43 not
proposed. (b) costs pages +0.9 KB gzip (+1.5 KB with the host routing) on a 3.8 KB runtime unless the neutral part
ships in a server-only entry, and roughly 3–6 days in Vite plus a Vite API decision; (a) costs a second runner class
beside Vite's. The engine side of the perf numbers and the compatibility results carry over; module load per file and
the mock results would need re-measuring. Details, the recommendation (propose (a), raise (b) as a question) and what
each project would decide: [DEVRUNTIME-OPTION.md](DEVRUNTIME-OPTION.md).

## Proposed stack layers (if the Rolldown PR follows the issue)

Left out of the proposal, still on the branch (the user's decisions, 2026-12-10/11): lazy evaluation (0004) and
0013's `globalThisAsTopLevelThis` runner option. Top-level `this` is `undefined`, as in native ESM.

1. Runner core on the pull protocol + payload source maps (0001, 0002).
2. Hooks for test runners: `beforeRun`, replacing failed externals, computed `import()` (0003, 0005, 0006, 0008).
3. Exports configurable + TLA waits (0007, 0009).
4. Parallel AST clone (0010, 0011). Independent of the runner: could go first, on its own.
5. Compatibility options and fixes (0012, 0013 without `globalThisAsTopLevelThis`), externals keyed by the copy
   each importer gets (0014).
6. Entry on demand: `renderModuleRunnerEntry` adds a file the graph lacks, so the host's entry can be empty (0015);
   it reads the bundler options without taking the bundler lock (0016).

## Optional Rolldown APIs deferred in DECISIONS.md ("revisit before proposing upstream")

All three would make the Vitest side depend less on runtime internals; none is needed for a test to pass today.

- **Replace / restore a module + a hook when a cached module is imported.** Recommend: **add before a Vitest PR, and
  name it in the Rolldown issue as planned.** The mock lifecycle (MOCK-PLAN A, E, F) works by swapping
  `moduleCache` entries and clearing `lazyRequests` and `factories`, which are private. Vitest cannot ship on those.
  A small public surface (`replaceModule(id, exports)`, `restoreModule(id)`, `onCachedImport(id)`) is sized at
  0.5–1 day in `module-runner.js`, with no codegen or payload change.
- **Importer passed to `initModule`.** Recommend: **defer; list it as a known limitation.** It only makes
  self-import detection exact (MOCK-PLAN F: an unrelated import of the mocked id during a factory's async gap gets the
  actual module). The cost is Rolldown codegen at every `initModule` call site plus payload size (~1 day) for an edge
  case no suite in the sweep hits.
- **Resolved id per stable id in payloads.** Recommend: **raise it as an open question in the Rolldown issue, with a
  narrower fix**: mark only modules with no file on disk (virtual ids) instead of carrying every resolved id. The
  ambiguity is Rolldown's own too (`#fileOf` for `import.meta` and `require`), and the Vitest side uses an
  `existsSync` heuristic today (MOCK-PLAN B). A per-virtual-module flag costs little payload; full resolved ids
  cost bytes on every module.

## Known gaps carried into the drafts

- 10 files that fail under the runner only, measured on `ea1598b8` (release binding) with `globalThisAsTopLevelThis`
  off (bench-data/vitest-compat/PULL-RESULTS.md, `pull-tlt-off/`): the 9 measured earlier with the option on, plus
  Vitest's `test/unit/test/top-level-this.test.ts` (1 test, asserts that a module's top-level `this` is `globalThis`).
  No other file changes; no file fails only on classic.
- MOCK-PLAN.md's known limitations of A and E+F.
- rebased/NOTES.md's open items: `require?.()` chains with the call inside, import attributes on external or computed
  `import()`, `import.meta.resolve` via CommonJS, a computed `import()` skipping the registry without
  `resolveDynamicImport`, `beforeRun` twice for overlapping imports, HMR for a root added on demand or reached only via
  computed `import()` after a full rebuild, TLA in a first-run factory, function text indentation, no `types` entry.
- Behavior change from 0014: runner subclasses see registry keys (`<id>\0<dir>` for a second copy of a package) in
  their hooks, not specifiers.
- nuxt: the runner is 12 ms/file slower than `lazyImports` and its main process peaks ~70 MB higher. The cost left is
  first-visit scans (mostly Vite plugin transforms) under the engine lock; the render cache already serves 93.6% of
  factories. The lock redesign that would let pulls skip waiting on a scan is sized, not built
  (perf/render-reuse/LOCK-DESIGN.md).
