# Vitest on svelte.dev: module runner prefetch

Measured 2026-12-03, 05:27–05:35 UTC, in one session: Claude Code cloud container, 4 vCPU Intel Xeon @ 2.10GHz, 15 GB RAM, Linux 6.18.44, otherwise idle. Node v24.22.3, pnpm 12.23.0.

## Result

The prefetch cuts module load per test file by 556 ms without a module cache and by 216 ms with a warm one, in 5 of 5 rounds each time, beyond the A/A spread. Wall time drops by 1.91 s (16%) without a cache, beyond the A/A spread in every round. With a warm cache the wall-time drop (0.84 s) is not established. The gain is much larger than on vueuse or nuxt (22–41 ms per file) because these 10 files each import a large graph (site-kit's markdown renderer, the app's server renderer) and load dominates the run: about 1.4 s of load per file against 60 ms of tests.

| Cache state                   | Wall s, A / A2 / B    | B−A wall s per round (mean)               | A2−A wall s per round (mean)              | Load ms/file, A / A2 / B | B−A load per round (mean)           | A2−A load per round (mean)     |
| ----------------------------- | --------------------- | ----------------------------------------- | ----------------------------------------- | ------------------------ | ----------------------------------- | ------------------------------ |
| fs module cache off (default) | 12.02 / 11.99 / 10.12 | −2.08, −2.20, −1.37, −1.52, −2.36 (−1.91) | −0.51, −0.44, +0.74, +0.30, −0.25 (−0.03) | 1457 / 1417 / 901        | −555, −580, −604, −552, −487 (−556) | +8, −129, +14, +12, −105 (−40) |
| fs module cache on, warm      | 8.51 / 8.33 / 7.66    | −0.92, −0.70, −2.42, −0.61, +0.45 (−0.84) | +0.01, +0.01, −0.67, +0.38, −0.58 (−0.17) | 715 / 660 / 499          | −281, −228, −308, −150, −113 (−216) | −84, −20, −47, −44, −82 (−55)  |

Per-file import time falls by 326–334 ms (75–81%). Fetch wait (time with a fetch in flight, see Phases) falls by 222 ms without a cache, since fetches overlap, and rises by 110 ms with a warm cache, as the waiting moves into the prefetch. Warm-cache A2 was faster than A in all 5 rounds (load −20 to −84 ms/file): a consistent A/A offset, not only noise. B−A load still exceeds the largest A2−A difference (84 ms) in every round, though in r5 only by 29 ms.

Test results are the same in all 30 measured runs and the 6 warm-ups: svelte.dev 3 failed | 34 passed (37), repl 12 passed (12), site-kit 51 passed (51).

Full tables: [runs/summary.md](runs/summary.md). Per-run records: `runs/<state>/results.jsonl`, logs `runs/<state>/<round>-<side>-<project>.log`, per-file phases `*.phase.json`.

## Setup

| Input                                                    | Revision                                                              |
| -------------------------------------------------------- | --------------------------------------------------------------------- |
| sveltejs/svelte.dev                                      | `7fb7bc77f670eab419ca992eccc2b8d7b01138f6`                            |
| Vitest (catalog `^4.1.8`)                                | 4.1.8, `@vitest/runner` 4.1.8; Vite 8.3.8 as installed                |
| A: vitejs/vite main                                      | `7ef42b169dafe5a7cf776f4295c7cf3d430fd3e4`                            |
| A2: same commit, separate worktree and build             | `7ef42b169dafe5a7cf776f4295c7cf3d430fd3e4` (dist byte-identical to A) |
| B: Dunqing/vite `wip/module-runner-prefetch-issue-order` | `7dff7729087cf9ea6116eb329ce893d8f7f7d9a5` + the Vitest patch below   |

B is 7ef42b1 plus two commits: b8094e0 (the prefetch) and 7dff772 (use another import's fetched-ahead results only if fetched after it started).

- Builds: a worktree each, `pnpm install --frozen-lockfile`, then `../../node_modules/.bin/rolldown --config rolldown.config.ts` in packages/vite. B's `dist/node/module-runner.js` contains `prefetchImports`; A's and A2's don't.
- App: `pnpm install --frozen-lockfile` with pnpm 12.23.0 (installed with npm into a separate prefix: the global pnpm here is 10.28 and rejects the lockfile, and `npx pnpm@12` fails on the app's devEngines). `node apps/svelte.dev/scripts/get_svelte_template.js` (the first half of its `test` script) ran once before the runs; it needs no network.
- Suite: `vitest run` in each of the three packages with tests, one after another: apps/svelte.dev (5 files), packages/repl (1), packages/site-kit (4). That is all 10 test files of the workspace; packages/docs-types has no tests. Nothing needs credentials or network. Vitest's own config otherwise; default pool (forks) and workers; pre-transform stays forced off. Reporters: `dot` and scripts/phase.mjs. Wall time per run is the sum of the three `vitest run` processes.
- The 3 svelte.dev failures fail on every run and side, including on the app's own Vite 8.3.8 before any change: vercel.test.ts expects one `/opencode/schema.json` rewrite and gets an extra `/pi/schema.json`; 2 tests in src/lib/server/renderer.spec.ts expect absolute links. They are assertion mismatches in the repository at this commit, not flakes. No flaky tests were seen.
- Linking: scripts/link.sh replaces both resolved Vite packages (`node_modules/.pnpm/vite@8.3.8_*/node_modules/vite`) with a symlink to the side's build. Before every project run, scripts/run.sh resolves `vite` and `vite/module-runner` from that project's Vitest and checks the realpath is the side's build, its commit, `prefetchImports` present only on B, the 6 passthrough lines present only on B and the 2 timing lines present on every side. Any mismatch stops the run; there were none. Afterwards the original packages and pristine Vitest files were restored (checked against the npm tarballs).
- Order: warm-up round 0 (discarded), then 5 rounds, A/A2/B rotated each round. Both cache states ran back to back (no cache first).
- Cache states. Vitest 4.1.8 has `experimental.fsModuleCache`, off by default.
  - Off: the default. Every run transforms the whole graph.
  - Warm: `--experimental.fsModuleCache --experimental.fsModuleCachePath=<per side and project>`; the warm-up fills each side's cache.

## Vitest patch (B only): vitest-4.1.8-static-imports.diff

Vite's `staticImports` does not reach Vitest 4.1.8's module runner, even with the fs module cache off. With the default forks pool, Vitest writes every transformed module to a tmp file and returns a rebuilt `{ cached, file, id, tmp, url, invalidate }` result instead of Vite's (`getCachedResult`). The fs module cache rebuilds results the same way and stores no import list. scripts/patch-vitest4-static-imports.mjs keeps the field in all of them:

1. `getCachedResult` copies `result.staticImports` (tmp copies, and fs cache misses).
2. The module-graph shortcut (`transformResult.__vitestTmp`) returns `transformResult.deps`, or the list kept from the cache entry.
3. A fs cache hit returns the stored list and keeps it on the graph node.
4. The fs cache entry's metadata stores `staticImports` on write and returns it on read.

The worker side (`{ code: readFileSync(result.tmp), ...result }`) already passes the field on. Vitest's runner subclass passes the callstack to `cachedRequest` unchanged, so the prefetch needs nothing else. The 5.1 patch in bench-data/vitest-pretransform (3 edits) does not cover 4.1.8: one anchor differs and 4.1.8's cache entry has no `deps`.

The patch is applied with a fresh inode for the file: pnpm hardlinks package files from its store, and both Vitest copies here share the same inodes.

The prefetch runs only with the patch. runs/diag/summary.txt counts prefetches and `fetchModule` calls by temporarily instrumenting B's built module-runner.js (scripts/diag.sh, restored byte-identical afterwards), summed over each project's worker processes:

| Run (B build)          | svelte.dev prefetches / fetches | repl  | site-kit    |
| ---------------------- | ------------------------------- | ----- | ----------- |
| no cache, patched      | 904 / 1532                      | 2 / 3 | 1319 / 2168 |
| no cache, unpatched    | 0 / 1872                        | 0 / 3 | 0 / 2680    |
| fs cache fill, patched | 920 / 1516                      | 2 / 3 | 1327 / 2160 |
| fs cache hit, patched  | 908 / 1528                      | 2 / 3 | 1324 / 2163 |
| fs cache, unpatched    | 0 / 1872                        | 0 / 3 | 2 / 2680    |

(The 2 unpatched prefetches come from a concurrent duplicate fetch that gets Vite's raw result while the cache entry is being written.) With the prefetch, the runner makes 18–19% fewer fetch calls in svelte.dev and site-kit.

## Phases: timing patch on every side (vitest-4.1.8-fetch-timing.diff)

Vitest 4.1.8 records `setupDuration` and `collectDuration` per file but no fetch time (5.x has `setupFetchDuration`/`collectFetchDuration`). scripts/patch-vitest4-fetch-timing.mjs, applied identically to A, A2 and B for all measured runs, tracks the worker's fetch-busy time (wall time with at least one fetch RPC in flight; overlapping fetches count once) and stores the part spent during collection as `collectFetchDuration`. A plain sum of fetch durations would count overlapping prefetches many times (43.9 s for a 1.4 s load in a trial). So, per file, summed over the 10 files and divided by 10:

- load = setup + collect (no project has setupFiles, so setup is 0);
- fetch wait = fetch-busy time during collection;
- import = collect minus fetch wait;
- env = `environmentLoad`, tests = the file's test duration.

## Reproduce

Scripts expect the layout `/home/user/w/{app,vite-A,vite-A2,vite-B,scripts,pristine}`, Node 24 at /opt/node24, and `vitest-dirs.txt` listing the app's Vitest package dirs. Apply the timing patch to both Vitest dirs once, then:

```sh
bash scripts/rounds.sh nocache 0 5
bash scripts/rounds.sh warm 0 5
node scripts/summ.mjs out nocache warm
```
