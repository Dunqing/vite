# Vitest: module runner prefetch on elk-zone/elk

Measured 2026-12-03 in one session: cloud container, 4 vCPU, 15 GB RAM, Node v22.23.5.

## Setup

- Project: elk-zone/elk dd8bd81, Nuxt 4.7.0, `@nuxt/test-utils` 4.4.0, Vitest 4.1.11. One Vitest project
  (`nuxt`, via `defineVitestProject`, `retry: 3`), 7 test files, 53 tests. All of them run offline; no subset.
  Command: `vitest run` with the project's own config (default workers), plus `--reporter=default
  --reporter=scripts/phase.mjs`.
- Install: `pnpm install --frozen-lockfile` (pnpm 12.23.0 switched to the project's pnpm 11.6.0). The tests pass
  without the `unocss`/`@unocss/preset-mini` workaround that `nuxt dev` needed in bench-data/framework-pretransform.
- The tests go through Vite's module runner: Vitest's worker `VitestModuleRunner` extends `ModuleRunner` from the
  resolved `vite/module-runner`, and each fetch is an RPC to Vitest's server-side fetcher, which calls Vite's
  `fetchModule`.
- Builds (worktrees of Dunqing/vite, `pnpm install --frozen-lockfile`, then `rolldown --config rolldown.config.ts`
  in packages/vite):
  - A: 7ef42b1 (vitejs/vite main). `prefetchImports` in dist/node/module-runner.js: 0.
  - A2: a second worktree and build of 7ef42b1, A/A control. Its dist is byte-identical to A's.
  - B: 7dff772 (`wip/module-runner-prefetch-issue-order`). This is main + 2 commits (b8094e0 adds the prefetch,
    7dff772 changes when another import's prefetched result is reused), not 1. `prefetchImports`: 3 matches.
- Both Vite dirs in elk's pnpm store (`vite@8.4.0`, used by Vitest and Nuxt 4.7, and `vite@7.3.8`, used by a
  nested Nuxt 4.4.7 dependency stack) are moved aside and replaced by a symlink to the side's build
  (scripts/elk-link-paths). They are restored at the end.
- Checked before every run (scripts/ph.sh exits on a mismatch; no mismatch in any run): both links point at the
  side's build; the Vite that Vitest resolves is that build and its commit; `prefetchImports` present only on B;
  the 6 `staticImports` patch lines only on B; the fetch-timing patch on every side.

## Vitest 4.1.11 patches

1. `scripts/patch-vitest41-static-imports.mjs` (B only): passes `staticImports` through.
   - Vitest's server-side fetcher writes every transformed result to a tmp file and returns a rebuilt object
     (`getCachedResult`), which drops `staticImports`. This happens on every run, with or without the fs cache.
   - The experimental fs module cache stores only id/url/file/importedUrls/mappings. `importedUrls` also has dynamic
     imports, so it is not a substitute (the Vitest 5.1 patch's `cachedModule.deps` has no 4.1 counterpart).
   - Changes, all in the `cli-api` chunk: copy `result.staticImports` in `getCachedResult`; store
     `fetchResult.staticImports` in the fs cache entry's metadata and return it on read; return it from
     `ModuleFetcher.getCachedModule` on a cache hit, keeping it on the module node's `transformResult` for the
     in-memory (`__vitestTmp`) hit.
   - The worker spreads the server's result (`{ code, ...result }`), so nothing else is needed.
   - Without the patch, B prefetches nothing (checks/check/pf-nopatch-B.log: the counter recorded no prefetch). With it, a temporary counter on P1's
     `[module runner] prefetching` debug line recorded 2848 prefetches (317 distinct URLs) in a cold run, and 2842
     and 2861 in two warm runs, the second served from the fs cache (checks/pf-*.txt). The counter was removed before
     the measured runs.
2. `scripts/patch-vitest41-fetch-timing.mjs` (every side, bench-only): Vitest 4.1 has no per-file fetch time.
   This backports Vitest 5.1's `setupFetchDuration`/`collectFetchDuration`: the worker's wall time blocked on
   fetch RPCs (union of in-flight intervals), split at the setup and collect boundaries in `@vitest/runner`.
   phase.mjs then reports the same phases as in bench-data/vitest-pretransform. The timer follows 5.1's definition,
   but it is a backport on another Vitest version, so compare these fetch-wait numbers only between the sides of
   this run, not with the Vitest 5.1 data.

## Phases (scripts/phase.mjs, per file, averaged over the 7 files)

- load = setup + collect; fetch wait = fetch time inside setup + collect; import = collect minus its fetch.
- env = environment setup (`@nuxt/test-utils`'s nuxt environment); tests = the file's test run.
- In this suite, tests are mostly module loading: modules are imported lazily from inside the tests. A
  non-measured run per side with a third counter around each file's test run (checks/tf-*.jsonl) gave fetch wait
  during tests of 1406 (A) vs 1086 (B) ms/file cold, and 234 vs 192 warm, out of ~1590 and ~590 ms/file of test time.

## Cache states

Vitest 4.1.11's fs module cache is opt-in (`experimental.fsModuleCache`, default false).

- cold (runs/cold): the default, no fs cache. Every run transforms the whole graph.
- warm (runs/warm): `--experimental.fsModuleCache --experimental.fsModuleCachePath=<dir per side>`, filled by the
  warm-up round.

Each state: warm-up round w0 (discarded), then 5 rounds. The order of A, A2, B rotates each round (scripts/rounds.sh).

## Results

Every run: exit 0, `7 passed (7) / 53 passed (53)`, no retries in the logs. No flaky tests seen.

### cold (default, no fs cache)

| side | vite    | runs | wall s mean (min-max) | load ms/file | import ms/file | fetch wait ms/file | env ms/file | tests ms/file |
| ---- | ------- | ---- | --------------------- | ------------ | -------------- | ------------------ | ----------- | ------------- |
| A    | 7ef42b1 | 5    | 10.15 (9.90-10.52)    | 706.2        | 117.8          | 463.5              | 344.9       | 1589.9        |
| A2   | 7ef42b1 | 5    | 10.22 (9.88-10.97)    | 698.6        | 117.2          | 458.4              | 335.3       | 1598.9        |
| B    | 7dff772 | 5    | 8.96 (8.79-9.10)      | 715.4        | 70.9           | 501.9              | 436.2       | 1063.8        |

Paired per-round differences vs A (r1-r5):

| pair | wall s                            | mean  | load ms/file                       | mean | import ms/file                    | mean  | fetch wait ms/file                 | mean  | env ms/file                         | mean  | tests ms/file                          | mean   |
| ---- | --------------------------------- | ----- | ---------------------------------- | ---- | --------------------------------- | ----- | ---------------------------------- | ----- | ----------------------------------- | ----- | -------------------------------------- | ------ |
| A2-A | -0.18, +0.12, -0.04, -0.64, +1.07 | +0.06 | -24.0, -3.3, -90.6, +6.7, +73.3    | -7.6 | -11.5, +6.1, +15.3, -17.8, +4.9   | -0.6  | -10.8, -7.6, -95.1, +36.3, +51.7   | -5.1  | -41.9, -0.3, +1.2, -25.3, +18.4     | -9.6  | -104.0, +12.8, +117.6, -116.3, +134.9  | +9.0   |
| B-A  | -1.36, -0.91, -1.33, -1.45, -0.89 | -1.19 | -113.9, +12.2, +49.9, +66.4, +31.2 | +9.2 | -72.8, -66.7, +19.3, -58.1, -56.3 | -46.9 | -45.4, +37.2, +25.3, +115.6, +59.4 | +38.4 | +143.5, +117.1, +56.2, +63.9, +76.1 | +91.4 | -480.3, -437.8, -554.2, -597.0, -561.1 | -526.1 |

### warm (fs module cache on)

| side | vite    | runs | wall s mean (min-max) | load ms/file | import ms/file | fetch wait ms/file | env ms/file | tests ms/file |
| ---- | ------- | ---- | --------------------- | ------------ | -------------- | ------------------ | ----------- | ------------- |
| A    | 7ef42b1 | 5    | 6.72 (6.57-7.02)      | 312.9        | 118.0          | 72.2               | 328.9       | 593.4         |
| A2   | 7ef42b1 | 5    | 6.84 (6.56-7.15)      | 324.7        | 119.7          | 74.0               | 341.1       | 611.9         |
| B    | 7dff772 | 5    | 6.33 (6.08-6.80)      | 279.1        | 59.5           | 105.8              | 333.0       | 439.6         |

Paired per-round differences vs A (r1-r5):

| pair | wall s                            | mean  | load ms/file                      | mean  | import ms/file                    | mean  | fetch wait ms/file                | mean  | env ms/file                      | mean  | tests ms/file                          | mean   |
| ---- | --------------------------------- | ----- | --------------------------------- | ----- | --------------------------------- | ----- | --------------------------------- | ----- | -------------------------------- | ----- | -------------------------------------- | ------ |
| A2-A | -0.24, -0.03, +0.39, +0.58, -0.09 | +0.12 | +28.1, -8.3, +27.1, +4.5, +7.2    | +11.7 | +0.5, -1.8, +16.5, +2.7, -9.6     | +1.7  | +16.1, -5.0, +0.3, -6.2, +3.6     | +1.7  | -17.5, -1.5, +25.7, +34.5, +19.6 | +12.2 | -7.6, +39.4, -14.1, +74.9, +0.4        | +18.6  |
| B-A  | -0.79, -0.51, +0.17, -0.26, -0.57 | -0.39 | -31.6, -67.8, -19.6, -36.6, -13.9 | -33.9 | -72.3, -72.0, -30.6, -68.5, -49.0 | -58.5 | +48.2, +29.3, +24.1, +35.0, +31.2 | +33.6 | -39.1, -8.1, +45.3, -0.3, +22.9  | +4.1  | -171.6, -156.0, -162.3, -158.7, -120.1 | -153.7 |

Per-file means by side: computed from runs/_/r_-*.phase.json.

## Answers

- Cold: B is 1.19 s faster (-11.7%), in 5 of 5 rounds, and every round is below the A/A range (-0.64 to +1.07).
  - The gain is in the tests phase (-526 ms/file, 5 of 5, A/A within ±135), where the tests load modules lazily.
  - Load per file (setup + collect) does not change: +9.2 ms mean, mixed sign, inside the A/A range (-91 to +73).
    Import drops by 47 ms/file (4 of 5 rounds) and fetch wait rises by 38 ms/file, as on vueuse and nuxt.
  - Env setup is 91 ms/file slower on B in 5 of 5 rounds (A/A -42 to +18). Not investigated; one guess is that the
    workers share one Vite server, so other files' prefetches queue ahead of the nuxt environment's own fetches.
- Warm: load per file drops by 34 ms in 5 of 5 rounds (A/A -8 to +28): import -58.5, fetch wait +33.6. Tests -154
  ms/file in 5 of 5 (A/A -14 to +75). Wall time -0.39 s mean is not established: 4 of 5 rounds negative, and the
  round differences (-0.79 to +0.17) overlap the A/A range (-0.24 to +0.58).

## Files

- runs/{cold,warm}/: per run log, phase JSON, results.jsonl, rounds.log, summary.md (scripts/summ.mjs).
- checks/: smoke runs, prefetch counts (pf-_.txt, one URL per prefetch),
  tests-phase fetch wait (tf-_.jsonl).
- logs/: Vite and elk installs and builds, the first stock run of elk on its own Vite 8.4.0.
- scripts/: ph.sh (one run), rounds.sh, phase.mjs, summ.mjs, the two Vitest patches, elk-link-paths.
