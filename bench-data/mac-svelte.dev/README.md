# svelte.dev dev SSR on macOS

Measured 2026-12-02, 14:07:06–14:16:45 UTC. MacBook Pro `Mac16,6`, Apple M4 Max, 16 CPU cores (12 performance and 4 efficiency), 64 GB RAM, macOS 27.0 (26A428), on AC power. Node `v24.23.0`, pnpm `12.23.0`.

| Input                                          | Revision                                   |
| ---------------------------------------------- | ------------------------------------------ |
| sveltejs/svelte.dev (`apps/svelte.dev`)        | `7fb7bc77f670eab419ca992eccc2b8d7b01138f6` |
| A and independent A2 (vitejs/vite main)        | `342ad0432d913909a497c5352b34434594bc6841` |
| B (Dunqing/vite `feat/module-runner-prefetch`) | `bb7b80365978be3cc84b0d964604f6f6ee732c59` |
| Original Linux harness (`ssr-svelte.dev/`)     | `a6efe51ab1726cad1002ae0926c7608ec10bc046` |

The app's frozen lockfile resolved SvelteKit 3.4.0 and Svelte 5.59.1. All Vite builds used separate clones, frozen installs, and `pnpm build-bundle` in `packages/vite`. The harness swaps both app Vite resolutions for each build, checks the app's resolved path, and checks for `fetchedModule.staticImports` in the resolved module runner (B only).

Run round 0 once and discard its timings. In rounds 1–10, rotate `A, A2, B` by one position each round. Each side and page gets a new server with `node_modules/.vite` deleted, then another with it retained. Each server gets a cold request and two warm requests. Pages: `/` and `/tutorial/svelte/welcome-to-svelte`.

## Results

| Page     | Cache | Cold B/A, median (min–max) | Cold A2/A, median (min–max) |
| -------- | ----- | -------------------------: | --------------------------: |
| `/`      | Fresh |        0.830 (0.809–0.862) |         0.995 (0.968–1.093) |
| `/`      | Kept  |        0.865 (0.825–0.889) |         1.001 (0.963–1.113) |
| Tutorial | Fresh |        0.879 (0.842–0.913) |         1.029 (0.984–1.072) |
| Tutorial | Kept  |        0.875 (0.848–0.930) |         1.006 (0.983–1.030) |

B was 12.1–17.0% faster by paired cold medians. In all 40 cold pairs the improvement exceeded the A2/A deviation from 1 in that round. The home page's second request with a fresh cache was 18.2% faster by paired median and cleared that same comparison in 10/10 rounds. No other warm or server-ready difference cleared it consistently.

| Page     | Cache | Cold `fetchModule` calls, A = A2 | B, median (min–max) | B below A | Unique IDs, all builds |
| -------- | ----- | -------------------------------: | ------------------: | --------: | ---------------------: |
| `/`      | Fresh |                             2037 |    1984 (1981–1992) |     10/10 |                   1625 |
| `/`      | Kept  |                             2037 |    1984 (1981–1988) |     10/10 |                   1625 |
| Tutorial | Fresh |                             2337 |    2342 (2280–2352) |      4/10 |                   1764 |
| Tutorial | Kept  |                             2337 |  2342.5 (2281–2349) |      2/10 |                   1764 |

All 360 measured page requests returned HTTP 200. For each page, all 60 cold responses had the same SHA-256 after normalizing only SvelteKit's per-server `version` timestamp. No server errors or warnings were found on any build; no kept-cache run logged forced re-optimization.

[Full latency summary](runs/summary.md) · [Per-round ratios](runs/paired-ratios.csv) · [Measured samples](runs/results.jsonl) · [Discarded warm-up](runs/warmup.jsonl) · [Normalized HTML hashes](runs/html-sha256-normalized.txt) · [Server logs](runs/server-logs.tgz)

## Reproduce

Copy the harness files from this directory to `bench/mac-harness`. Set up the pinned app at `bench/app` and the three pinned builds at `bench/vite-A`, `bench/vite-A2`, and `bench/vite-B`. Install the app with `npm_config_manage_package_manager_versions=false pnpm install --frozen-lockfile`. In `bench/app/apps/svelte.dev`, run `node scripts/get_donors.js` and `node scripts/get_svelte_template.js`, copy the generated `donors.{js,jpg}` in `src/routes/_home/Supporters` to `contributors.{js,jpg}`, and copy in the harness's `bench.config.ts`.

With the Mac on AC power and otherwise idle, use Node `v24.23.0` and run:

```sh
caffeinate -is bash bench/mac-harness/rounds.sh bench/warmup 0 0
node bench/mac-harness/check.mjs bench/warmup 0 0
caffeinate -is bash bench/mac-harness/rounds.sh bench/measured 1 10
node bench/mac-harness/check.mjs bench/measured 1 10
node bench/mac-harness/summarize.mjs bench/measured/results.jsonl
node bench/mac-harness/pair.mjs bench/measured
```
