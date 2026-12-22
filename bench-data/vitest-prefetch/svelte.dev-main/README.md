# Vitest main on svelte.dev: module runner prefetch

Measured 2026-12-22 in one Claude Code cloud container: 4 vCPU Intel Xeon @ 2.30GHz, 16 GB RAM, Linux 6.18.44, otherwise idle. Node v24.24.0.

## Result

On Vitest main the prefetch gives no measurable gain on this suite, cold or warm. Vitest's own `fetchWarmModules` and import prewarm already leave one fetch RPC per test file (10 in all), on every side.

5 rounds, means. "Spread" is the largest |A2−A| of any round; the last two columns count rounds where B−A is beyond it (faster / slower).

| State | Wall s, A / A2 / B | B−A wall | Load ms/file, A / A2 / B | B−A load | Wall rounds beyond A/A | Load rounds beyond A/A |
| --- | --- | --- | --- | --- | --- | --- |
| cold | 5.54 / 5.59 / 5.53 | −0.01 s (−0.2%) | 492 / 503 / 497 | +5 (+0.9%) | 0 / 0 (spread 0.79 s) | 0 / 0 (spread 91 ms) |
| warm | 3.89 / 4.09 / 4.06 | +0.17 s (+4.4%) | 242 / 263 / 250 | +7 (+3.0%) | 0 / 1 (spread 0.57 s) | 0 / 0 (spread 40 ms) |

In the warm state A2, identical to A, is also 0.20 s (5.1%) slower than A, so B's +0.17 s is not a regression signal.

Prefetch does run on B, in both states: 915 (svelte.dev), 2 (repl), 1333 (site-kit). Per-file import time (collect minus fetch wait) falls by 21 ms cold and 15 ms warm while fetch wait rises by 25 and 22 ms.

Test results are identical on all sides, states and runs: svelte.dev 3 failed | 34 passed (37), repl 12 passed (12), site-kit 51 passed (51). These are the same 3 failures as on Vitest 4.1.

Full tables: [runs/summary.md](runs/summary.md). Records: `runs/{cold,warm}/results.jsonl`, one log and phase file per run.

## What Vitest main's own features do here

Counted by instrumenting the installed Vitest and B's module runner (scripts/diag.mjs, restored before measuring; raw lines in runs/diag/). Counts are summed over each project's workers, for one cold run; the warm run's worker-side counts are the same.

| Side, project | transport calls | fetch RPCs | `fetchWarmModules` calls | answered from its snapshot | prewarm calls / server fetches | runner prefetches |
| --- | --- | --- | --- | --- | --- | --- |
| A svelte.dev | 1868 | 5 | 5 | 559 | 5 / 458 | 0 |
| A repl | 3 | 1 | 1 | 1 | 1 / 2 | 0 |
| A site-kit | 2680 | 4 | 4 | 803 | 4 / 802 | 0 |
| B svelte.dev | 1581 | 5 | 5 | 559 | 5 / 457 | 915 |
| B repl | 3 | 1 | 1 | 1 | 1 / 2 | 2 |
| B site-kit | 2252 | 4 | 4 | 803 | 4 / 806 | 1333 |

Both features run on every side and in both states. The rest of the transport calls are answered in the worker without a fetch (`cached`, builtins, Vitest imports). Warm runs hit the fs module cache: with `DEBUG=vitest:cache:fs`, site-kit on B logged 244 writes / 0 reads cold and 0 writes / 719 reads warm.

## Control: `fetchWarmModules` turned off

Same rounds with the snapshot returned empty on every side (scripts/nowarm.mjs). Prewarm stays on. Run separately after the main rounds, so compare sides within this table only.

| State | Wall s, A / A2 / B | B−A wall | Load ms/file, A / A2 / B | B−A load | Wall rounds beyond A/A | Load rounds beyond A/A |
| --- | --- | --- | --- | --- | --- | --- |
| cold | 5.84 / 5.97 / 5.80 | −0.04 s (−0.7%) | 552 / 550 / 509 | −44 (−7.9%) | 0 / 0 (spread 0.76 s) | 3 / 0 (spread 37 ms) |
| warm | 4.34 / 4.39 / 4.19 | −0.15 s (−3.5%) | 312 / 295 / 273 | −39 (−12.5%) | 3 / 2 (spread 0.22 s) | 2 / 0 (spread 49 ms) |

Without the snapshot the prefetch moves waiting around (import −172 / −185 ms per file, fetch wait +129 / +146 ms) and saves about 40 ms of load per file, with no wall-time gain established. So `fetchWarmModules` removes what little is left, but it is not the only reason the large 4.1 gain is gone: the gain stays small without it. Prewarm, which transforms the graph on the server while the worker starts, is the likely other reason; it was not turned off to test that.

## Compared with Vitest 4.1.8

From [the 4.1 run](https://github.com/Dunqing/vite/tree/wip/vitest-prefetch-final-svelte.dev/bench-data/vitest-prefetch/svelte.dev) (2026-12-03). Different container, Vitest and B commit, so only the B−A differences are comparable.

| Vitest | State | Wall s A → B | B−A wall | Load ms/file A → B | B−A load |
| --- | --- | --- | --- | --- | --- |
| 4.1.8 | no fs cache (its default) | 12.02 → 10.12 | −16% | 1457 → 901 | −556 |
| 4.1.8 | fs cache, warm | 8.51 → 7.66 | not established | 715 → 499 | −216 |
| main | cold (fs cache on, empty) | 5.54 → 5.53 | none | 492 → 497 | +5 |
| main | warm | 3.89 → 4.06 | none | 242 → 250 | +7 |

## Setup

| Input | Revision |
| --- | --- |
| sveltejs/svelte.dev | `7fb7bc77f670eab419ca992eccc2b8d7b01138f6` |
| vitest-dev/vitest main (5.2.0-beta.3) | `5570eb09c11554dc687b7687723964751cfc8842` + the patch below |
| A: vitejs/vite main | `7ef42b169dafe5a7cf776f4295c7cf3d430fd3e4` |
| A2: same commit, separate worktree and build | `7ef42b169dafe5a7cf776f4295c7cf3d430fd3e4` |
| B: feat/module-runner-prefetch | `435ab59836d0d708cf813d8a85f1db5aec9a4084` |

- Builds: Vite with scripts/build-vite.sh. Vitest with `pnpm@11.29.0 install --frozen-lockfile && pnpm build`, then `pnpm pack` of every public package.
- App: the tarballs added as `overrides` (app-pnpm-workspace.diff), `pnpm@12.23.0 install --no-frozen-lockfile`, `node apps/svelte.dev/scripts/get_svelte_template.js` once. scripts/link.sh points the app's resolved `vite` packages at a side's build.
- Before every project run, scripts/run.sh checks that Vitest resolves `vite` and `vite/module-runner` to the side's build and commit, that only B has `prefetchImports`, and that the Vitest patch is present.
- Suite: `vitest run` in apps/svelte.dev, packages/repl and packages/site-kit (10 files), one after another. Wall is the sum of the three processes. Default pool and workers; `fsModuleCache` on by default. The only flags are `--fsModuleCachePath` (a directory per side and project) and the `dot` and scripts/phase.mjs reporters.
- cold: fs module cache, Vite `cacheDir` (so also one dependency-optimizer dir per build) and `node_modules/.cache` removed first (scripts/clear.sh). warm: a second run right after, caches kept.
- Order: warm-up round w0 (discarded), then 5 rounds with A/A2/B rotated; each side runs the suite cold, then warm.
- Phases come from Vitest main's own per-file `collectDuration` and `collectFetchDuration` (wall time with a fetch in flight, overlaps counted once), so no timing patch: load = setup + collect, import = collect − fetch wait.

## Vitest patch: vitest-main-static-imports.diff

Applied to the one build all sides use. A server that doesn't send `staticImports` (A, A2) gets no change in behavior: in the diag runs no snapshot entry had the field on A.

Vitest rebuilds fetch results from disk and drops `staticImports`, so without the patch the prefetch never starts. The patch carries the field through `getCachedResult`, repeat fetches of a module already on disk, the fs module cache metadata and cache hits, and the `fetchWarmModules` snapshot. The last one goes beyond `getCachedResult` and the fs cache: almost every module now reaches the runner through that snapshot, and without the field there the prefetch would stop after the entry module.
