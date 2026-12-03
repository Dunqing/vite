# Vitest 4 with module runner prefetch: cloudflare-workers-nextjs-saas-template (vinext)

Measured 2026-12-03 in one cloud session: 4 vCPU Intel Xeon @ 2.10GHz, 15 GB RAM, Node v22.23.5.

## Answer

The prefetch ran in every B run and made this project's Vitest suites faster in both cache states. Test results were
identical on every side.

| suite, cache state    | wall B−A, mean (per round)                       | A2−A, mean (per round)                      | load ms/file B−A (A2−A)        | B wall vs A |
| --------------------- | ------------------------------------------------ | ------------------------------------------- | ------------------------------ | ----------- |
| unit, cold (default)  | −1.92 s (−2.66, −0.80, −1.92, −1.98, −2.26)      | −0.31 s (−0.84, −0.48, +1.11, −0.80, −0.57) | −18.9, 5/5 rounds (−1.1, ±8.3) | −6.8%       |
| unit, warm (fs cache) | −0.48 s (−0.23, −0.58, +0.18, −0.68, −1.10)      | −0.14 s (+0.34 … −0.47)                     | −10.1, 5/5 rounds (−0.6, ±3.3) | −2.0%       |
| integration, cold     | −15.72 s (−18.26 … −11.87)                       | −2.10 s (−2.68 … −1.00)                     | −737, 5/5 rounds (−58, ±130)   | −17.3%      |
| integration, warm     | −11.87 s (−17.83, +5.15, −17.40, −16.05, −13.21) | −5.38 s (one round −22.26)                  | −615, 4/5 rounds (−204)        | −13.7%      |

- **unit** (node environment, threads pool, 267 files): import time per file falls 58–63 ms in every round. Most
  of the fetching moves into the prefetch: fetch wait rises 44–48 ms. Net load per file is 10–19 ms lower in every
  round, well beyond the A/A spread.
  - Cold: wall time is lower in 5 of 5 rounds and beyond the A/A range in 4 of 5.
  - Warm: wall time is not established. The sign is mixed and the effect is inside the A/A range.
- **integration** (`@cloudflare/vitest-plugin`, workerd, 57 files): the largest effect measured for the prefetch
  in Vitest so far.
  - Cold: B is faster by 11.9–18.3 s in every round (median 75.3 s vs 89.9 s for A and 88.3 s for A2).
  - Warm: medians 74.9 s (B), 90.4 s (A), 88.7 s (A2).
  - Main is bimodal here and B is not. Most A and A2 runs take 86–94 s, but 6 of 24 (warm-ups included) take 68–75 s:
    warm r2 A and A2, warm r5 A2, the warm state's two warm-ups and the cold warm-up A2. B runs take 72.5–78.0 s, plus one 60.8 s warm-up. In the one round where
    both main sides were fast (warm r2), B was 5 s slower than A.
  - So B mostly removes main's slow mode and doesn't beat main's fast mode. The difference between the modes is
    almost all fetch wait (1.35 vs 2.16 s/file). The logs show no difference. The cause is not known.
  - workerd only advances timers on I/O, so per-file phase times there are coarse (whole milliseconds) and leave
    out CPU time. Use wall time there.
- Fetch-wait numbers come from a measurement patch for Vitest 4 (below). They don't compare with the Vitest 5.1
  data in `bench-data/vitest-pretransform`.

## Setup

- Project: LubomirGeorgiev/cloudflare-workers-nextjs-saas-template at c2d247d. Vitest 4.1.12,
  `@cloudflare/vitest-plugin` 1.9.2, vinext 1.4.6, installed Vite 8.3.8.
  - Installed with pnpm 12.23.0, `pnpm install --frozen-lockfile`.
  - The `pnpm` on PATH in the project directory is 10.28.0, so 12.23.0 was run as
    `node ~/.local/share/pnpm/.tools/pnpm/12.23.0_*/node_modules/pnpm/bin/pnpm.mjs`.
  - drizzle-kit and skills stay unapproved ("awaiting approval"); the tests don't need them.
- Builds: `pnpm install --frozen-lockfile`, then `../../node_modules/.bin/rolldown --config rolldown.config.ts` in
  packages/vite, one worktree each (Vite 8.4.1):

  | side | commit  | worktree           | notes                                                              |
  | ---- | ------- | ------------------ | ------------------------------------------------------------------ |
  | A    | 7ef42b1 | /home/user/vite-a  | vitejs/vite main                                                   |
  | A2   | 7ef42b1 | /home/user/vite-a2 | separate worktree and build, A/A control; dist byte-identical to A |
  | B    | 7dff772 | /home/user/vite-p1 | P1: main + b8094e0 (prefetch) + 7dff772 (stale-read fix)           |

  P1's `dist/node/module-runner.js` contains `prefetchImports`; main's doesn't. Note that 7dff772 is 2 commits on
  top of 7ef42b1, not 1.

- Suites, with the project's own configs and nothing changed except reporters and the fs cache flags:
  - unit: `vitest run --config vitest.unit.config.ts` (node environment, `pool: "threads"`, 267 files).
  - integration: `CLOUDFLARE_VITE_FORCE_LOCAL=true vitest run --config vitest.integration.config.ts`. It runs as
    one Vitest process. The project's `scripts/run-integration-tests.mjs` shards it into 2 processes on 4 CPUs;
    that wasn't used, so each run is one server and one runner pool. Local Miniflare bindings (D1, KV, queues), 57 files.
  - e2e: skipped.
- Every run ran offline (`scripts/offline.sh`): a new network namespace with only loopback up (`scripts/loup.py`)
  and the proxy variables removed. Both suites pass offline on stock Vite 8.3.8 too (`runs/orig-*-offline.log`).
  The "unreachable" lines in the integration logs come from the tests' own mocks (Stripe, KV, Iconify).
  No credentials were used.
- Per run, `scripts/ph.sh`:
  - points every `node_modules/.pnpm/vite@*/node_modules/vite` (one: vite@8.3.8) at the side's `packages/vite`;
  - verifies that Vite as resolved from Vitest's package is that build, with the expected commit, the
    `prefetchImports` count and the Vitest patch line counts;
  - gives each side its own `node_modules/.vite` (deps optimizer and Vitest results cache) and fs module cache dir.
    Nothing failed verification. The project was restored at the end (Vite 8.3.8 resolves again, Vitest dist unpatched).
- Cache states. Vitest 4.1 has `experimental.fsModuleCache`, but it is off by default.
  - cold = the project default (no fs module cache);
  - warm = `--experimental.fsModuleCache --experimental.fsModuleCachePath=<per side>`, filled by the warm-up round.
- Rounds: warm-up w0 (discarded) and r1–r5, side order rotated each round (`scripts/rounds.sh`, `scripts/all.sh`),
  `--reporter=dot --reporter=scripts/phase.mjs`. Vitest's pre-transform stays forced off.

## Vitest patches

1. **`scripts/patch-vitest4-static-imports.mjs`** (the passthrough, B side only, warm state only). It makes 6
   one-line additions to `vitest/dist/chunks/cli-api.*.js`:
   - `getCachedResult()` copies `staticImports`;
   - the fs cache's `saveCachedModule()` stores them in the cache file's metadata, and `getCachedModule()` reads
     them back;
   - `ModuleFetcher.getCachedModule()` returns them for a module read from disk and keeps them on the node
     (`__vitestStaticImports`) for later hits in the same run.

   With the fs cache off, the threads pool gets Vite's result unchanged: `cacheFs` is false, so no tmp copy is
   made, and `processResultSource` spreads the result. The cold state needs no patch: P1 + stock Vitest
   prefetched 5,312 times in the unit suite. The forks pool (`cacheFs = true`) goes through `getCachedResult` even
   in the cold state and would need edit 1 there.

   Verification (`runs/verify`, counting copy of P1's module runner via `scripts/count-prefetch.sh`, not used for
   the measured runs):

   | run                                             | prefetches issued / used | rpc fetches        |
   | ----------------------------------------------- | ------------------------ | ------------------ |
   | unit cold, P1 + stock Vitest                    | 5,312 / 5,312            | 4,961 (A: 4,961)   |
   | integration cold                                | 48,610 / 48,610          | 28,077 (A: 28,077) |
   | unit warm, first 5-line patch, fully cached run | 42                       | 4,961              |
   | unit warm, final 6-line patch, fully cached run | 5,344                    | 4,961              |
   | integration warm, final patch                   | 48,700                   | 28,077             |

   The first version of the patch missed `FileSystemModuleCache.getCachedModule()`, which rebuilds the metadata
   field by field. Without the 6th line, warm runs prefetched almost nothing. Every measured run used the final
   patch.

2. **`scripts/patch-vitest4-fetchwait.mjs`** (measurement only, applied identically to A, A2 and B). Vitest 4 has
   no `setupFetchDuration` / `collectFetchDuration`, so this adds them:
   - the worker transport's `rpc().fetch` is wrapped to accumulate wall time with at least one fetch in flight;
   - `@vitest/runner`'s `collectTests` stores the deltas over setup and collect.

   phase.mjs then computes, per file: fetch wait = setup + collect fetch time; import = collect − its fetch;
   load = setup + collect.

## Files

- `summary.md`: per state, the side table, paired per-round differences, wall-time medians and verification counts.
- `runs/<suite>-<state>/`: `results.jsonl` (one line per run: wall ms, Vite dir and SHA, patch line counts, test
  results, phase totals), `<label>-<side>.phase.json` (per-file phases) and `rounds.log`.
- `runs/logs.tgz`: every Vitest run log. `runs/orig-*.log`: stock Vite baseline runs, online and offline.
  `runs/saas-install.log`: the pnpm 12.23.0 install.
- `scripts/`: `all.sh`, `rounds.sh`, `ph.sh`, `phase.mjs`, `summ.mjs`, both patches, `count-prefetch.sh`,
  `offline.sh`, `loup.py` and `build.sh`.
