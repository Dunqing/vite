# Rebased series: notes

Series `0001`–`0012` on rolldown/rolldown `8f03933d` (v1.5.0, 2026-12-10), Dunqing/rolldown `feat/dev-module-runner` = `239acd86` (`0001`–`0011` = `eec006d6`). The old series (on `cabdc773`, `5bf932d3`) is `../000*.patch`. The decision to port to the pull protocol (option A) is in `../DECISIONS.md`.

## What changed per commit

Main's pull-based HMR and lazy compilation (rolldown#11944) removed `compileEntry(moduleId, clientId)`, per-client server state, and every path a client could name. Main's render cache (#11953) keys factories by stamp and importee facts.

- `0001` runner: rebuilt on the pull protocol. The runner is a `DevRuntime` that pulls with its own have-set (`renderPatch`; `knownGen` -1, no query limit). A file it has no number for goes through the new host-only `DevEngine.renderModuleRunnerEntry(file, query)` (Rust `render_module_runner_entry`, NAPI, TS). That method fails without `moduleRunner`. It serves only a module the graph holds, gives the module a session number, adds it as a lazy root, and returns `epoch` and `outDir` with the answer. `renderPatch` is unchanged. The transport is `{ renderPatch, renderModuleRunnerEntry, resolveDynamicImport? }`, so a `DevEngine` is itself a transport. Edits reach the runner when the host forwards pushes (`markStale`). Payloads now run in strict mode. Also new: payload-use tracking in `initModule`, and the browser package export key.
- `0002` source maps: a payload runs as `<outDir>/__rolldown_hmr_patch.js?n=<nonce>`, the name main prepares maps for. The map is dropped on main's `onPayloadReleased`. `outDir` comes from the entry answer unless the host passes one.
- `0003` `beforeRun`: overrides main's `requestLazy(id, isNodeMode)`. Pulls are deduped per id.
- `0004` lazy evaluation: the `lazyExports` verdict reads the importee's whole closure, so it is now part of the render cache key (`HmrStage::factory_inputs`). Without that, main's debug check "a cached HMR factory differs from a fresh render" fires (checked by reverting).
- `0005`: unchanged in intent; merged with the payload-use tracking.
- `0006` computed `import()`: `resolveDynamicImport` stays host-only, needs `moduleRunner`, and returns the target `file`. The runner pulls that file through `renderModuleRunnerEntry`. A proxy that no module imports is scanned only if `resolveDynamicImport` handed it out (`LazyCompilationContext::runtime_entries`: target stable id → proxy). Only the host's entry pull can scan it; a page's `renderPatch` never does.
- `0007`, `0008`: test updates only.
- `0009`: also fixes a race: a run that `reset()` evicts during its top-level await no longer clears or sets the next run's state.
- `0010` (renamed from "a lazy chunk" to "a pulled payload") and `0011`: main still cloned ASTs serially before each parallel render, in the pull payload and in the three HMR change-detection renders. Both commits still apply. The −23% from `../bench/parallel-clone-timing.txt` was measured on the old base and was not measured again.

- `0012` (compatibility worker, `239acd86`): externals resolve from their importer (`loadExternal(id, importer)`, `importExternal(id, importer)`, `importNative(id, importer)`, one vm script per importing file, ~10 µs); reads of `require`/`__filename`/`__dirname` become `commonJsGlobal(id, name, flags)` per read site (CommonJS modules always; ES modules with the runner option `commonJsGlobalsInEsm`, otherwise Node's `ReferenceError`); runner option `uninitializedExportsAsUndefined` (the user's "Copy behind an option"; only TDZ errors of the getter's own binding, not a body's); `import()` of a failed external retries; `ERR_MODULE_NOT_FOUND` on an unresolved computed `import()`; builtins in `import.meta.resolve`; `import.meta`/CommonJS paths drop a stable id's query. Results: `bench-data/vitest-compat/PULL-RESULTS.md` (N-only files 97 in the sweep, 94 on `eec006d6`, 26 on `239acd86`).

## Verification on `eec006d6`

- Debug binding.
- Rust: clippy `--deny warnings`, `cargo fmt --check`, `cargo check --workspace --all-features --all-targets --locked`, `cargo test -p rolldown -- hmr lazy dev_mode` (122 + 15), `rolldown_dev` (75), `rolldown_common` + lazy plugin, typos, ls-lint.
- Node: `test:main` 2373 passed, 2 skipped; watcher 94; `dev-module-runner` 10 tests, 4 of them new: an edit through a forwarded push, the entry's guards, the render-cache key, and the TLA race; `test:types`, `vp fmt`, knip, publint (rolldown).
- `vp check` fails only on the unbuilt `@rolldown/browser`; publint fails only on `@rolldown/browser` and `@rolldown/debug`, which were not built. Both are known.
- Mock fixture with the pull scripts and Vite `rolldown-canary`: 9 files and 14 tests pass under N and C (setup in `bench-data/vitest-rolldown-module-runner/README.md`, "Pull protocol").
- `/code-review` medium on `0001`, on `0006`, and on the whole series. Its must-fix findings are fixed.

## Verification on `239acd86` (`0012`)

Same gate as below (debug binding): clippy, fmt, `cargo check --workspace --all-features --all-targets --locked`, `cargo test -p rolldown -- hmr lazy dev_mode` (122 + 15), `rolldown_dev`, `rolldown_common` + lazy plugin, typos, ls-lint; test:main 121 files passed (1 skipped), watcher 4 files, test:types, `vp fmt`, knip, publint (rolldown). `dev-module-runner` 11 tests (1 new). Mock fixture 9/14 under N and C. Three `/code-review` medium rounds; round 3's fixes were trimmed instead of grown (static externals: first load of an id decides, failure included).

## Open items (for the compatibility worker or later)

These were already in the old series unless marked new.

- (`0012`) Externals are keyed by bare id: the first importer's load decides for all, a failure included (two workspace packages with different versions of one package share the first). Fix: key by resolved URL; needs the importer in the external's registry key (codegen), ~0.5–1 day.
- (`0012`) `require?.('./bundled')` (optional call) is not rewritten to the registry; it loads natively.
- Import attributes on an external `import()` or a computed `import()` are dropped.
- `import.meta.resolve` uses CommonJS resolution: ESM-only packages throw (builtins fixed in `0012`). Vitest uses Vite's `createNodeImportMeta`; making it Rolldown's default means a process-wide resolve hook like Vite's (small–medium).
- Without `transport.resolveDynamicImport`, a computed `import()` skips the registry, so mocks don't apply.
- An external that failed to load stays failed for static imports (`externalErrors`); `import()` retries (`0012`).
- `beforeRun` can run twice for overlapping imports of one module, so an async mock factory can run twice.
- A target reached only through a computed `import()` may stop getting HMR after a rebuild drops its route.
- Lazy evaluation: a runner that holds an importer's factory keeps the old `lazyExports` verdict after an importee gains side effects. Freezing a lazy namespace throws a proxy invariant error.
- `root` defaults to `process.cwd()`; stable ids are relative to the engine's `cwd`.
- No `types` entry for `rolldown/experimental/module-runner`.
- The runner learns of edits only through forwarded pushes (`markStale`) or a catch-up in its next pull.
- The entry must be in the graph: a host has to write an entry that `import()`s every test file.
- The sweep's "Lazy entry module not found in cache" crash does not reproduce on the pull path: automocking.spec now gets the entry gate's `is not in the module graph` (a module reached only through `import type` + `vi.importActual`). The error still exists in `HmrStage::lazy_routes`.
- Cycle-read option: done in `0012` (`uninitializedExportsAsUndefined`, `__exportAll` only; `__reExport` forwards to the source namespace).
- Top-level `this` is `undefined` (strict payloads); Vitest's classic runner gives `globalThis` (top-level-this.test).
- Importers in the graph do not wait for a module whose top-level await is pending (reset-modules-imports.test). Waiting needs the import chain (to avoid the `x` awaits `import(y)`, `y` imports `x` deadlock), e.g. AsyncLocalStorage: medium.
