# Sizing cross-client render reuse

Estimate only. Nothing here lands on `feat/dev-module-runner`.

**Recommendation:**

1. Take the parallel AST clone now: one line, −29% render locally.
2. Then build the cache, keyed by module and stamp. It is worth about 10–13 ms of lock hold per nuxt file, about 300 lines, and 60–180 MB on nuxt unless capped.
3. Keep "source maps on demand" as the next step after the cache: with the cache it would trim the remaining ~1.4 ms per payload.

## 1. Why nuxt's render costs ~10× step 1's

The cost comes from module size and source maps, not from anything per client. Step 1's `real.mjs` rendered 9 small modules per payload, about 90 KB, and no plugin returned a map. nuxt payloads carry 47 modules per file and about 0.5–1.5 MB each, and every module has a sourcemap chain from Vite's transform.

**Reproduction.** `render.mjs` takes every `.ts` file under Vite's `packages/vite/src/node` as an entry: 103 entries, 52.9 bundled modules each on average. With `TRANSFORM=1`, a JS plugin transforms TS with `transformSync` and returns its map, as Vite's pipeline does.

**Build and runs.** Dunqing/rolldown `wip/dev-module-runner-lock-timing` `bd3db149` (`1f268ae3` + timing), release binding, 4 vCPU, Node 24, one client at a time. The table pools repeat rounds from two runs (206 compiles). Script: `parts.mjs`.

| Part (per compile, ms)                    | Maps on          | `sourcemap: false` |
| ----------------------------------------- | ---------------- | ------------------ |
| renderMs (walk + render + join + map out) | **8.3–8.6**      | **5.3**            |
| walk (possession filter)                  | 0.04             | 0.04               |
| parallel render, wall                     | 6.8–7.0          | 5.2                |
| ↳ AST clone, CPU (**serial**)             | 2.7–2.8          | 2.5                |
| ↳ `make_semantic`, CPU                    | 4.1–4.4          | 3.8                |
| ↳ finalizer, CPU                          | 2.2–2.4          | 2.0                |
| ↳ codegen, CPU                            | 5.2–5.4          | 2.4                |
| ↳ sourcemap collapse, CPU                 | 1.2–1.3          | 0                  |
| graph rows + join                         | 0.38             | 0.12               |
| map processing + JSON (`processMapWall`)  | 1.1–1.2          | 0                  |
| payload code / map                        | 591 KB / 1000 KB | 591 KB / 0         |

That is about 130 µs of render per module, in the same range as nuxt's 150–360 µs. nuxt's 4 workers also compete for those 4 cores, and Vite's chains are longer.

Lock records from nuxt (`exp3-prescan-lock/N-24-12149-1.lock.jsonl`), render by size:

| Modules | Compiles | Mean modules | Render mean (ms) | µs/module |
| ------- | -------- | ------------ | ---------------- | --------- |
| < 10    | 1025     | 1            | 0.47             | 362       |
| 10–39   | 153      | 19           | 6.8              | 354       |
| 40–149  | 145      | 73           | 20.9             | 287       |
| 150–399 | 26       | 168          | 25.8             | 154       |

Most of the CPU goes to re-deriving and printing each module: AST clone and `make_semantic` (about 50%), codegen (about 35%), and the finalizer. All of it is the same for every client.

**Cheap partial win, measured: clone the AST on the rayon thread.** `compile_lazy_entry` clones every module's AST serially before the parallel render. Moving the clone into the parallel map (`parallel-clone.diff`, applies to `1f268ae3`) brought renderMs from 8.3–8.6 to 5.9–6.1 ms (−29%) in two runs. Output is unchanged. nuxt gains less, because its workers already use the cores.

## 2. What is reusable, and what stays per client

A module's render is `render_module_code(module, stamp, with_sourcemap)`. It reads the module's AST and sourcemap chain, the options, and facts about the module's importees:

- whether each importee is external or bundled;
- its exports kind and interop;
- its stable id;
- with `lazyEvaluation`, `is_deferrable` over the importee's whole static closure: side effects, CommonJS, TLA, synthesized exports.

It reads nothing about the client.

- **Reusable:** each module's `(code, Option<SourceMap>)` output from `render_module_code`, keyed by `(ModuleIdx, stamp, with_sourcemap)`.
- **Stays per client:**
  - the possession walk (`collect_unheld_sync_deps`, 0.04 ms);
  - the graph-rows prelude for the carried set;
  - the `SourceJoiner` join over the carried modules;
  - `process_code_and_sourcemap` and the payload filename;
  - `carried` / pending payloads.

  These are about 1.5 ms of the 8.3 with maps, mostly map processing and JSON, and about 0.15 ms without.

- **Invalidation:**
  - Stamps already advance for a changed module and for importers of a module whose interop changed, so the key includes the stamp.
  - The transitive `is_deferrable` facts are not stamped. A conservative rule covers them: clear the whole cache on every HMR rebuild and full build (idx can change), and on any lazy merge that replaces an existing non-proxy module or changes side-effect overrides.
  - A lazy merge that only adds new modules keeps the cache, which is nuxt's common case. A merge never rewrites an existing module's import records; the proxy is the walk root and is never rendered.
  - HMR patches can use the same cache on the same key.

## 3. Estimate

- **Gain on nuxt.** On a hit, the remaining work is walk, rows, join and map output: about 1.8 of 8.3 ms, so a hit saves about 78% of render.
  - nuxt run 1 rendered 19,181 modules over 1,349 compiles. With U unique bundled modules, the hit rate is 1 − U/19,181: 90% at U = 2,000, 84% at U = 3,000. U wasn't measured.
  - Render is 17.8 ms per file, so the cache saves about 17.8 × 0.84–0.9 × 0.78 ≈ 11.7–12.5 ms of lock hold per file. Call it 10–13 ms with noise. Lock wait for other workers drops too.
  - The upper bound is about 15 ms of nuxt's 142.7 ms load per file (N), or about 2% of wall time.
  - On top of the parallel clone, the gain is about the same in ms, since hits skip the clone too.
- **Size:**
  - cache struct and clear points in `ScanStageCache` / bundler: ~50 lines;
  - lookup and fill in `compile_lazy_entry` (and optionally `render_hmr_patch`) in `hmr_stage.rs`: ~40 lines;
  - clear hooks in `merge`, `apply_module_side_effects_overrides`, HMR rebuild and full build: ~30 lines;
  - tests (reuse across clients, invalidation on edit, on interop change, with `lazyEvaluation`): ~150–200 lines.
  - Total about 300 lines, in `rolldown` (`hmr_stage.rs`, `scan_stage_cache.rs`). `rolldown_dev` needs no change.
- **Memory:**
  - Here a cached entry is about 11 KB of code plus about 19 KB of map in JSON per module; in memory the `SourceMap` is likely larger.
  - At U = 2,000–3,000 that is 60–180 MB on the dev server.
  - It drops to about 25–35 MB if only code is cached and maps are re-rendered, but then a hit saves less: codegen with maps and the collapse stay.
  - A byte cap (LRU) bounds it.
- **Risks:**
  - Stale output if a render input escapes the key or the clear points: an importee fact that changes without a stamp or a merge. The conservative clears cover the known ones, and tests must pin interop and `lazyEvaluation` closure changes.
  - Output must be deterministic for a fixed input, which a test can assert by comparing a cache hit with a forced re-render.
  - The #9969 gate, possession tracking, mocks / `beforeRun`, and lazy proxies are unaffected: the cache sits after the gate and the walk, and only replaces `render_module_code`.
  - Memory, as above.
- **Source maps on demand:** `sourcemap: false` saves 36% of render here (8.3 → 5.3 ms). It removes codegen mappings, the collapse and map output.
  - Sending maps only when a stack trace needs them needs a server API that renders a module's or payload's map later, plus a runner/RPC change. That is about the "lazy source maps" item in INVESTIGATION.md, a bit more on the Rolldown side.
  - Without the cache it saves about 6 ms per nuxt file. With the cache it would remove most of the remaining ~1.4 ms per payload left on a hit.

## Landed: parallel clone (`0010`, `a0cb2b9c`)

The user chose the parallel clone only. On `render.mjs` with `TRANSFORM=1` (103 entries, 53 modules each), the
618 payloads of 3 rounds, code and maps, are byte-identical between `1f268ae3` and `a0cb2b9c`. Each is a release
binding, selected with `NAPI_RS_NATIVE_LIBRARY_PATH`. Whole `compileEntry` per repeat visit by a fresh client
(JS-side, rounds 1–2), 5 interleaved pairs: `1f268ae3` 11.00–11.80 ms (mean 11.26), `a0cb2b9c` 8.30–8.95 ms
(mean 8.68), −23%. The new build is faster in every pair (`parallel-clone-timing.txt`).

## Landed: parallel clone for HMR patches (`0011`, `5bf932d3`)

The same change for the three HMR render paths: the pre-rebuild capture, the unchanged-output recheck and the patch.

`hmr.mjs` sets up a plain dev-mode entry that statically imports 96 of the `.ts` files under Vite's `src/node`,
copied with the rest of `src/`. It uses `TRANSFORM` source maps, and one client registers after the first build.
Each file then gets an appended export plus `import.meta.hot?.accept()`, one edit per update. The 96 patches,
code and maps, are byte-identical between `a0cb2b9c` and `5bf932d3` after the random temp-dir name is
normalized. A second `a0cb2b9c` run was identical too (A/A). With `BATCH=8`, the watcher groups the edits into
updates differently from run to run, so batched patches can't be compared byte for byte.

Timing was not established. Edit-to-update latency is about 16.5 ms on both builds (16.4 / 16.6 for `a0cb2b9c`,
16.5 for `5bf932d3`). It is dominated by the watcher, and each patch carries one module.
