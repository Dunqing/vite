# Rebased series: notes

**Current series (2026-12-22):** 15 commits on rolldown/rolldown main `7354b4bb`, Dunqing/rolldown
`feat/dev-module-runner` = `61f68d34`. The patches keep their old numbers, so `0004` (lazy evaluation) is missing: it
was removed. See "Rebase onto `7354b4bb` and removal of `0004`" at the end. The sections between describe the series as
it was on `8f03933d`; SHAs there are the old ones.

Series `0001`–`0015` on rolldown/rolldown `8f03933d` (v1.5.0, 2026-12-10), Dunqing/rolldown `feat/dev-module-runner` = `e5bb04d4` (`0001`–`0013` = `5c4ad564`) (`0001`–`0012` = `239acd86`) (`0001`–`0011` = `eec006d6`). The old series (on `cabdc773`, `5bf932d3`) is `../000*.patch`. The decision to port to the pull protocol (option A) is in `../DECISIONS.md`.

## What changed per commit

Main's pull-based HMR and lazy compilation (rolldown#11944) removed `compileEntry(moduleId, clientId)`, per-client server state, and every path a client could name. Main's render cache (#11953) keys factories by stamp and importee facts.

- `0001` runner: rebuilt on the pull protocol. The runner is a `DevRuntime` that pulls with its own have-set (`renderPatch`; `knownGen` -1, no query limit). A file it has no number for goes through the new host-only `DevEngine.renderModuleRunnerEntry(file, query)` (Rust `render_module_runner_entry`, NAPI, TS). That method fails without `moduleRunner`. It serves only a module the graph holds, gives the module a session number, adds it as a lazy root, and returns `epoch` and `outDir` with the answer. `renderPatch` is unchanged. The transport is `{ renderPatch, renderModuleRunnerEntry, resolveDynamicImport? }`, so a `DevEngine` is itself a transport. Edits reach the runner when the host forwards pushes (`markStale`). Payloads now run in strict mode. Also new: payload-use tracking in `initModule`, and the browser package export key.
- `0002` source maps: a payload runs as `<outDir>/__rolldown_hmr_patch.js?n=<nonce>`, the name main prepares maps for. The map is dropped on main's `onPayloadReleased`. `outDir` comes from the entry answer unless the host passes one.
- `0003` `beforeRun`: overrides main's `requestLazy(id, isNodeMode)`. Pulls are deduped per id.
- `0004` lazy evaluation (**removed 2026-12-22**): the `lazyExports` verdict reads the importee's whole closure, so it is now part of the render cache key (`HmrStage::factory_inputs`). Without that, main's debug check "a cached HMR factory differs from a fresh render" fires (checked by reverting).
- `0005`: unchanged in intent; merged with the payload-use tracking.
- `0006` computed `import()`: `resolveDynamicImport` stays host-only, needs `moduleRunner`, and returns the target `file`. The runner pulls that file through `renderModuleRunnerEntry`. A proxy that no module imports is scanned only if `resolveDynamicImport` handed it out (`LazyCompilationContext::runtime_entries`: target stable id → proxy). Only the host's entry pull can scan it; a page's `renderPatch` never does.
- `0007`, `0008`: test updates only.
- `0009`: also fixes a race: a run that `reset()` evicts during its top-level await no longer clears or sets the next run's state.
- `0010` (renamed from "a lazy chunk" to "a pulled payload") and `0011`: main still cloned ASTs serially before each parallel render, in the pull payload and in the three HMR change-detection renders. Both commits still apply. The −23% from `../bench/parallel-clone-timing.txt` was measured on the old base and was not measured again.

- `0012` (compatibility worker, `239acd86`): externals resolve from their importer (`loadExternal(id, importer)`, `importExternal(id, importer)`, `importNative(id, importer)`, one vm script per importing file, ~10 µs); reads of `require`/`__filename`/`__dirname` become `commonJsGlobal(id, name, flags)` per read site (CommonJS modules always; ES modules with the runner option `commonJsGlobalsInEsm`, otherwise Node's `ReferenceError`); runner option `uninitializedExportsAsUndefined` (the user's "Copy behind an option"; only TDZ errors of the getter's own binding, not a body's); `import()` of a failed external retries; `ERR_MODULE_NOT_FOUND` on an unresolved computed `import()`; builtins in `import.meta.resolve`; `import.meta`/CommonJS paths drop a stable id's query. Results: `bench-data/vitest-compat/PULL-RESULTS.md` (N-only files 97 in the sweep, 94 on `eec006d6`, 26 on `239acd86`).

- `0013` (compatibility worker 2, `5c4ad564`): runner option `globalThisAsTopLevelThis` (the user's "Copy behind an option"; the factory is called with that `this`, the factory text is unchanged); `require?.('./bundled')` goes to the registry (the scanner already recorded it; only the finalizer skipped the `ChainExpression` form); `import()` waits for modules in the target's static closure whose top-level await an earlier import started, except bodies the importing code runs in (`AsyncLocalStorage` around async factories; a store counts only while its run is the pending one). Not built: Vite `import.spec`'s `Function#toString` indentation, which needs each module body printed at indent 0 and wrapped as text with a source-map line shift (~0.5–1 day).

- `0014` (pre-upstream worker, `4d376e79`): externals are keyed by the copy each importer gets, not by the bare id. A load from a new directory (Node resolves bare and relative specifiers, `#imports` too, from the importer's directory) gets the key of the copy whose namespace Node handed out, or a new key: `id` for the first-requested directory's copy, `<id>\0<directory>` for others; absolute paths and builtins are their own key. Factories read externals through `externalKey(id, __rolldown_module_id__)` (codegen: `initModule`, `loadExports`, `export *`). `externalSources` maps a key to `{ id, importer }` so a runner can resolve its mocks by file; `loadExternal` resolves to the key; `beforeRun([key])` for an external `import()`. A failed load keeps a key of its own directory (a retry that succeeds gives its copy to no other directory); a failed key a retry left is dropped unless a mock is registered under it. Behavior change for runner subclasses: hooks see keys, not specifiers, for second copies.
- `0015` (`e5bb04d4`): `renderModuleRunnerEntry(file)` adds a file the graph does not hold: `Bundler::add_module_runner_entry` resolves the path as `import(file)` with no importer (through `resolveId` hooks and the lazy plugin), records the proxy as a runtime entry like `resolveDynamicImport`'s, and the entry pull scans it. Refused: an external, a path that resolves to another module (a symlinked path; the error names the target), a missing file. Host-only and gated on `moduleRunner` as before; a page's pull still can't name a path or scan such a proxy. The harness (`scripts-pull/runner-config.mjs`) now writes an empty entry; `ROLLDOWN_ENTRY_ALL_TESTS=1` restores the old one.

## Verification on `e5bb04d4` (`0014`, `0015`)

Release binding. Rust: fmt, clippy `--workspace --all-targets --deny warnings` (CI's command; with `--all-features` it fails on an unfulfilled `#![expect(clippy::print_stderr)]` in untouched `rolldown_binding/src/lib.rs`), `cargo check --workspace --all-features --all-targets --locked`, `cargo test -p rolldown -- hmr lazy dev_mode` (122 + 15), `rolldown_dev` (75), `rolldown_common` + lazy plugin, typos, `cargo ls-lint`. Node: test:main 2376 passed (2 skipped), watcher 94, test:types, `vp fmt`, knip, publint. `dev-module-runner` 13 tests (1 new: two copies of one package, a retry in one directory, a mock of one copy, `reset()`; 2 changed: one runner sees the root's failure after `pkg`'s success; the path entry adds a module outside the graph and it gets edits). Two `/code-review` medium rounds: round 1 (shared failed keys handed a retried copy to other directories; mock sync after a retry; stale doc; symlink message) fixed; round 2 (registration chain could stall a directory behind another's slow load; orphaned failed keys; nits) fixed, not reviewed a third time. Mock fixture 10/15 under C and N (debug binding, empty entry). Compat: see `bench-data/vitest-compat/pull-entry/`.

## Verification on `eec006d6`

- Debug binding.
- Rust: clippy `--deny warnings`, `cargo fmt --check`, `cargo check --workspace --all-features --all-targets --locked`, `cargo test -p rolldown -- hmr lazy dev_mode` (122 + 15), `rolldown_dev` (75), `rolldown_common` + lazy plugin, typos, ls-lint.
- Node: `test:main` 2373 passed, 2 skipped; watcher 94; `dev-module-runner` 10 tests, 4 of them new: an edit through a forwarded push, the entry's guards, the render-cache key, and the TLA race; `test:types`, `vp fmt`, knip, publint (rolldown).
- `vp check` fails only on the unbuilt `@rolldown/browser`; publint fails only on `@rolldown/browser` and `@rolldown/debug`, which were not built. Both are known.
- Mock fixture with the pull scripts and Vite `rolldown-canary`: 9 files and 14 tests pass under N and C (setup in `bench-data/vitest-rolldown-module-runner/README.md`, "Pull protocol").
- `/code-review` medium on `0001`, on `0006`, and on the whole series. Its must-fix findings are fixed.

## Verification on `239acd86` (`0012`)

Same gate as below (debug binding): clippy, fmt, `cargo check --workspace --all-features --all-targets --locked`, `cargo test -p rolldown -- hmr lazy dev_mode` (122 + 15), `rolldown_dev`, `rolldown_common` + lazy plugin, typos, ls-lint; test:main 121 files passed (1 skipped), watcher 4 files, test:types, `vp fmt`, knip, publint (rolldown). `dev-module-runner` 11 tests (1 new). Mock fixture 9/14 under N and C. Three `/code-review` medium rounds; round 3's fixes were trimmed instead of grown (static externals: first load of an id decides, failure included).

## Verification on `5c4ad564` (`0013`)

Debug binding. Rust: fmt, clippy `--deny warnings`, `cargo check --workspace --all-features --all-targets --locked`, `cargo test -p rolldown -- hmr lazy dev_mode` (122 + 15), `rolldown_dev`, `rolldown_common` + lazy plugin, typos, `cargo ls-lint`. Node: test:main 2374 passed, 1 failed under load (`dev-lazy-compile` "keeps the fetched route behind requestLazy ('CommonJS')", ran next to cargo; passed 3 of 3 alone on the same build), watcher 94, test:types, `vp fmt`, knip, publint. `dev-module-runner` 12 tests (1 new; 2 extended). Mock fixture 9/14 under N and C (fresh `/home/user/w/fixture`; a bad runner path fails all 9 under N). Two `/code-review` medium rounds: round 1's must-fix (a body's AsyncLocalStorage store outlived its run) and round 2's (the test used `Promise.withResolvers`, missing on Node 20) are fixed.

## Open items (for the compatibility worker or later)

These were already in the old series unless marked new.

- (`0012`) ~~Externals are keyed by bare id~~: fixed in `0014`.
- (`0013`) `require?.('./x').foo` and other chains with the call inside are still not rewritten (only a bare `require?.('./x')` is).
- Import attributes on an external `import()` or a computed `import()` are dropped.
- `import.meta.resolve` uses CommonJS resolution: ESM-only packages throw (builtins fixed in `0012`). Vitest uses Vite's `createNodeImportMeta`; making it Rolldown's default means a process-wide resolve hook like Vite's (small–medium).
- Without `transport.resolveDynamicImport`, a computed `import()` skips the registry, so mocks don't apply.
- An external that failed to load stays failed for static imports (`externalErrors`); `import()` retries (`0012`).
- `beforeRun` can run twice for overlapping imports of one module, so an async mock factory can run twice.
- A target reached only through a computed `import()` may stop getting HMR after a rebuild drops its route.
- `root` defaults to `process.cwd()`; stable ids are relative to the engine's `cwd`.
- No `types` entry for `rolldown/experimental/module-runner`.
- The runner learns of edits only through forwarded pushes (`markStale`) or a catch-up in its next pull.
- ~~The entry must be in the graph~~: `0015` adds a missing file on demand. Open: whether such a root keeps getting updates after a full rebuild (shared with computed `import()` targets).
- The sweep's "Lazy entry module not found in cache" crash does not reproduce on the pull path: automocking.spec now gets the entry gate's `is not in the module graph` (a module reached only through `import type` + `vi.importActual`). The error still exists in `HmrStage::lazy_routes`.
- Cycle-read option: done in `0012` (`uninitializedExportsAsUndefined`, `__exportAll` only; `__reExport` forwards to the source namespace).
- (`0013`) A factory that runs a TLA dependency for the first time does not wait for it (factories run synchronously; needs async importer factories, whose verdict depends on the importee's closure). A callback that a TLA body leaves behind does not wait for that body while it is pending. Payload function text is indented two levels deeper than the plain transform's (Vite import.spec).

## `0016` (render-reuse worker, `ea1598b8` on `e5bb04d4`)

- `0016` perf: `renderModuleRunnerEntry` no longer locks the bundler just to read its options (the engine keeps the
  options, which are fixed for the life of the `Bundler`); `DevEngine::bundler_options` is now sync. No measured
  gain on nuxt or svelte.dev (NR−N within the A/A spread), see `../upstream/perf/render-reuse/README.md`. Not pushed
  to `feat/dev-module-runner` yet: that push was refused by the worker session's permission check and waits for
  the user; the commit is on Dunqing/rolldown `wip/dev-module-runner-render-reuse-on-e5bb04d4`.
- Render reuse: nothing to build. Main's render cache (#11953) already serves 93.6% of nuxt's factories, 0
  evictions, ~38.5 MB. The engine lock redesign is a design note only (`../upstream/perf/render-reuse/LOCK-DESIGN.md`).
- Measurement-only tracing (`RD_LOG=hmr_render_cache=debug,dev_lock=debug`): Dunqing/rolldown
  `wip/dev-module-runner-render-reuse` `97f23a70`, on 5c4ad564; not for landing.
- Verification on `ea1598b8` (debug binding): `cargo fmt --check`, `cargo clippy --workspace --all-targets -D
  warnings`, `cargo check --workspace --all-features --all-targets --locked`, `cargo test -p rolldown -- hmr lazy
  dev_mode`, `rolldown_dev`, `rolldown_common` + lazy plugin (293 passed), test:main 2376 passed / 2 skipped
  (13 `dev-module-runner`), watcher 94, test:types 7, typos, `vp fmt`. `/code-review` medium: three nits, none
  applied (a test that may have relied on the old lock wait reads output of an already-awaited build; two style
  points).
- (`0016`, update) Landed at the user's request as its own commit: Dunqing/rolldown `feat/dev-module-runner` fast-forwarded `e5bb04d4` → `ea1598b8`.

## Rebase onto `7354b4bb` and removal of `0004` (2026-12-22)

1. `ea1598b8` (16 commits on `8f03933d`) → `dbce81a2` (16 commits on `7354b4bb`). No textual conflict. One fix, in `0001`: `use arcstr::ArcStr;` in `crates/rolldown_dev/src/dev_engine.rs`, because rolldown#12260 dropped the import. The old tip is on `wip/dev-module-runner-pre-rebase-ea1598b8`.
2. `dbce81a2` → `61f68d34` (15 commits): `0004` dropped at the user's request, with everything of the option: the option, its validator, schema and binding types, `lazyExports`, `is_deferrable`, `HmrStage::factory_inputs` (the render cache key is `render_inputs` again), `cache_hash`, its test and the loop over it in the export-spy test, and its parts of `design.md`. `dbce81a2` is kept on `wip/dev-module-runner-with-lazy-evaluation`.

   What the later commits lost or changed because of it (range-diff shows nothing else):
   - `0005`, `0007`: their edits to `is_deferrable`'s comment and to the lazy namespace; one sentence of `0007`'s message.
   - `0012`, `0013`: `design.md` principles 8 and 9 are now 7 and 8, and so is the reference in `hmr_ast_finalizer.rs`; `0013`'s top-level await note no longer compares to lazy evaluation.
   - `0014`: also deletes `make_runtime_call_with_id`, which has no caller left.
   - `design.md` says again, as `0001` wrote it, that lazy evaluation is not implemented.

Verification on `61f68d34`:

- Every commit from `0005` on passes clippy (`--all-targets --deny warnings` on the four touched packages) and `cargo fmt --check` on its own.
- Rust: fmt, typos, ls-lint, clippy and check over the workspace, `cargo test --workspace --exclude rolldown_binding` (3761 passed), `rolldown_dev` with all features (75), allocs and generator leave the tree clean.
- Node (debug binding): test:main 2510 passed / 2 skipped (two fewer than on `dbce81a2`: the lazy evaluation test and one loop variant), watcher 101, types 8, stability, Rollup suite, knip, publint, published-package check, dev-server tests 113 + 3.
- vite-tests: serve and build pass. serve-bundled failed one worker test once ("named", relative base) and then passed twice in full and 8 times alone. Unit: `http.spec.ts` "detects port conflict when server listens on :: (IPv6)" times out, as before the removal (no IPv6 in the container).
- Not run: WASI jobs, the browser package, the esbuild snapshot diff, the mock fixture.
- Compat with top-level `this` left `undefined`: the same 10 runner-only files (`bench-data/vitest-compat/pull-61f68d34/`).
- `/code-review` medium on the removal: one finding, the dead helper above, fixed.
- Timing: svelte.dev against `dbce81a2`, 10 pairs, no difference (`../upstream/perf/rebased-2026-12/svelte-lazy/`).
