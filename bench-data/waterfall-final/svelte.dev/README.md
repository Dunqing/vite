# Cost of the limit of 64 on the svelte.dev dev server (cold `/`)

Measured 2026-12-09 in a Claude Code cloud container (4 vCPU Xeon, Linux 6.18.44), Node v24.22.3. sveltejs/svelte.dev `7fb7bc77` (`apps/svelte.dev`), dev SSR with the runner in the Vite process; one module (`src/lib/server/content.ts`) has 1,244 static imports.

Sides: M = main 7ef42b1; M2 = same commit, own clone and build (A/A control); U = 7dff772 (prefetch, no limit); P = 435ab59 (limit of 64 + pre-transform skip). Builds as in the Vitest README. `link.sh` symlinks both of the app's Vite packages to the side's build and prints its commit and `prefetchImports` count (0 on M/M2, 3 on U/P). Each side has its own dependency-optimizer cacheDir (`node_modules/.vite-<side>`, set through `BENCH_CACHEDIR` in `trace.config.ts`). `rounds.sh 0 10`: round 0 discarded (fills the cache), then 10 rounds with the four sides rotated, a fresh dev server per sample, one cold request to `/`, kept dependency cache. The app also needs `donors.{js,jpg}` (from `scripts/get_donors.js`) copied to `contributors.{js,jpg}`.

All 40 samples: 200, 1,614 modules evaluated. `fetchModule` calls: M/M2 2,037; U 1,979–1,996; P 1,983–1,989.

## Cold first request, ms (`runs/`, `summary.txt`)

| Side | mean | median | min–max   |
| ---- | ---- | ------ | --------- |
| M    | 4856 | 4761   | 4612–5404 |
| M2   | 4810 | 4795   | 4610–5020 |
| U    | 3407 | 3401   | 3241–3604 |
| P    | 3514 | 3555   | 3262–3760 |

P − U per round: +156, +330, −22, −35, +180, +111, +12, +147, +156, +35 (mean +107 ms, +3%; P slower in 8 of 10 rounds). M2 − M per round: −499, +64, +69, +76, −151, +183, +186, −155, −341, +114 (mean |diff| 184 ms, max 499).

**Result:** the limit of 64 costs about 100 ms (3%) of the cold request on average, but that is inside the A/A spread: only 2 of 10 rounds have |P − U| larger than that round's |M2 − M|, and the sides' ranges overlap. It is not established. Both keep the full gain over main (U −1449, P −1342 ms mean vs M; the P vs U gap is 8% of that gain).

## Files

`rounds.sh`, `link.sh`, `rec.mjs`, `trace.config.ts` (same as `bench-data/waterfall-svelte.dev`, with paths and per-side cacheDir changed), `runs/<side>-<round>.json` (trace per sample), `summary.txt`.
