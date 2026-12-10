# Upstream proposal drafts: Rolldown module runner and its Vitest integration

Drafts for review. Nothing here is posted.

| File                       | For               | Venue (recommended; the user decides)                                                                                                                                                                                               |
| -------------------------- | ----------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| [rolldown.md](rolldown.md) | rolldown/rolldown | Issue first, then a PR stack. Rolldown's contribution guide asks for an issue before a PR for new features and public APIs, and asks for AI usage to be disclosed.                                                                  |
| [vitest.md](vitest.md)     | vitest-dev/vitest | Issue (feature request) first. The Vitest side is a patch on built dist and overlaps #12149. Vitest's AI policy requires issue and PR text in the author's own voice, so this file is an outline to write up, not paste-ready text. |
| [vite-tdz.md](vite-tdz.md) | vitejs/vite       | Later, the user's proposal: remove the SSR transform's `undefined` fallback for uninitialized exports, then the runner's `uninitializedExportsAsUndefined`. Outline (Vite's AI policy also asks for the author's own words).        |
| [perf/](perf/)             | both              | Timing data behind every number in the drafts.                                                                                                                                                                                      |

Code: Dunqing/rolldown `feat/dev-module-runner` = `5c4ad564`, 13 commits on rolldown/rolldown main `8f03933d` (v1.5.0).
Vitest side: `bench-data/vitest-compat/scripts-pull/` on this branch.

Numbers in the drafts: Rolldown `5c4ad564` release binding, Vite `rolldown-canary` `833c1f0`, Vitest #12149 `4e8041b`

- scripts-pull at `6c2de10f`, measured 2026-12-10 ([perf/svelte.dev](perf/svelte.dev/README.md),
  [perf/nuxt](perf/nuxt/README.md)). `6c2de10f` fixed the harness's CommonJS check (typescript.js was bundled; before it,
  N showed no gain on svelte.dev: [perf/svelte-pre-lexer](perf/svelte-pre-lexer/summary.md)). After the fix, N fails the
  same files on the three compatibility suites as before (`bench-data/vitest-compat/pull-lexer/`).

Related: vitejs/vite#24373 (Vite module runner prefetch, the user's other line of work) is an open issue with no
comments yet. It speeds up Vite's classic runner without bundled dev, so the drafts present it as complementary.

## Proposed stack layers (if the Rolldown PR follows the issue)

Lazy evaluation (0004) is left out of the proposal (the user's decision, 2026-12-10); it stays on the branch.

1. Runner core on the pull protocol + payload source maps (0001, 0002).
2. Hooks for test runners: `beforeRun`, replacing failed externals, computed `import()` (0003, 0005, 0006, 0008).
3. Exports configurable + TLA waits (0007, 0009).
4. Parallel AST clone (0010, 0011). Independent of the runner: could go first, on its own.
5. Compatibility options and fixes (0012, 0013).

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

- The 9 files that fail under the runner only (bench-data/vitest-compat/PULL-RESULTS.md).
- MOCK-PLAN.md's known limitations of A and E+F.
- rebased/NOTES.md's open items (externals keyed by bare id, `require?.()` chains, import attributes on external or
  computed `import()`, `import.meta.resolve` via CommonJS, `beforeRun` twice for overlapping imports, HMR for targets
  only reached via computed `import()`, entry must list every file, TLA in
  a first-run factory, function text indentation).
