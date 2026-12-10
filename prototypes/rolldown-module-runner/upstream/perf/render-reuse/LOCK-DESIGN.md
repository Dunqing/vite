# Engine lock redesign: design note (not built)

The question was whether to let module runner pulls stop waiting on the engine-wide bundler lock
(`DevEngine::bundler`, a `tokio::sync::Mutex<Bundler>`), "option A" in
`bench-data/vitest-12149/nuxt/PRESCAN.md`. The nuxt breakdown below says the ceiling is small and the
change is large, so only its cheap part was built (`2ee5c084`, see README.md).

## What the lock costs on nuxt now

Traced runs of N on nuxt `unit` (306 files, 4 workers, all passing), with Dunqing/rolldown
`aafec163` (tracing on top of the fix) and the same tracing on 5c4ad564 (`trace-base`), release
bindings. Per test file:

| Build                     | Wait (all pulls)                         | Hold | Scan in hold | Render in hold |
| ------------------------- | ---------------------------------------- | ---- | ------------ | -------------- |
| 5c4ad564 + tracing, run 1 | 6.8 (2.9 of it on the options-only lock) | 29.0 | 22.4         | 5.6            |
| 5c4ad564 + tracing, run 2 | 9.1 (7.7 on the options-only lock)       | 28.9 | 22.8         | 5.2            |
| 2ee5c084 + tracing        | 5.5                                      | 29.6 | 23.4         | 5.1            |

- Hold is mostly first-visit scans: each test file's graph goes through Vite's plugin pipeline once,
  inside `HmrStage::scan_lazy_routes`, with the lock held. V does the same transforms, outside any
  engine-wide lock.
- Wait is what option A could remove: 5–9 ms per file, about 3–6% of N's 161 ms load. Its median is 0;
  the p99 is 25–30 ms, a pull queued behind another worker's scan.
- Render reuse already works (main's #11953): 93.6% of factories come from the cache; see README.md.

## Why scans can't simply leave the lock

`ModuleLoader::new` takes `&mut ScanStageCache` for the whole fetch, and the fetch writes it as it goes:
`module_id_to_idx` (new modules get their index while plugins run), `barrel_state`, `pending_rescans`,
`fetch_when_reached`, `importers`. `merge` then folds the loader's output into the snapshot. A render
reads that snapshot, the HMR session (its own mutex) and the render cache.

Options, from cheapest:

1. **Renders don't wait for a scan's fetch (A1).** Split the fetch from the merge: the fetch works on a
   fork of the mutable index state (`module_id_to_idx`, barrel state, the two queues) and the plugin
   hooks, without the bundler; the merge re-takes the bundler, checks that no HMR rebuild, full build or
   other merge ran since the fork (a generation counter), and folds the fork back, or redoes the fetch.
   Pulls that need no scan (repeat visits, `renderPatch`) proceed meanwhile.
   - Correctness surface: two merges that both assign indices to the same new module; an edit that
     lands during the fetch (the watcher's `pending_rescans`, `fetch_when_reached` and stamps must still
     see it); `ScanStageCache` invariants that `merge` assumes; plugin hooks running while an HMR
     rebuild also runs hooks (Vite's plugin container is not known to allow that).
   - Size: ModuleLoader/ScanStageCache API split plus the retry path, ~600–1,200 lines with tests, in
     `rolldown` (`module_loader`, `scan_stage_cache`, `hmr_stage`) and `rolldown_dev`.
   - Gain: at most the wait behind scans, ~3–7 ms per nuxt file. Scans still queue behind each other.
2. **Concurrent scans of different routes (A2).** A1 plus several forks merging in turn. Adds
   index-assignment conflicts between forks. Larger, same order of gain plus part of the scan
   serialization (bounded by 4 workers sharing one Node main thread for the JS plugin hooks anyway).
3. **Fewer lock acquisitions per pull (built).** `renderModuleRunnerEntry` locked the bundler once
   only to read its options, then again for the pull. The options are fixed for the life of the
   `Bundler`, so `2ee5c084` keeps them on the engine. Gain: one queueing per entry pull instead of
   two. In the traced runs total wait went from 6.8–9.1 to 5.5 ms per file; see README.md for whether
   it shows in timing.

## Recommendation

Don't build A1/A2 for nuxt: 3–7 ms per file at best (about 2–4% of load, under 1% of wall time) for a
change to the scan cache's ownership model with a merge-retry path. Reconsider if a suite shows
lock wait that is a large share of load (many workers, slow plugins), measured with the tracing commit
(`RD_LOG=dev_lock=debug,hmr_render_cache=debug`).
