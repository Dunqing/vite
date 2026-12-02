# svelte.dev dev SSR: prefetch concurrency

Measured 2026-12-02, 16:48:58–17:01:33 UTC. MacBook Pro `Mac16,6`, Apple M4 Max (12 performance and 4 efficiency cores), 64 GB RAM, macOS 27.0 (26A428), on AC power. Node `v24.23.0`, pnpm `12.23.0`.

| Input                                                   | Revision                                   |
| ------------------------------------------------------- | ------------------------------------------ |
| sveltejs/svelte.dev (`apps/svelte.dev`)                 | `7fb7bc77f670eab419ca992eccc2b8d7b01138f6` |
| A and independently built A2 (16 concurrent prefetches) | `5836057750c72dc01c4788ff4898013b689f43e0` |
| B (unlimited concurrent prefetches)                     | `a10e6b27235b9a3514a46c343f4647d796f8a5ae` |
| M (main, no prefetch)                                   | `7ef42b169dafe5a7cf776f4295c7cf3d430fd3e4` |
| Starting macOS harness                                  | `9ba4701e7ad715d7170c45fabd19c3436df9c433` |

The app is unchanged from the [earlier macOS setup](../mac-svelte.dev/README.md), including the donor copies used for the contributor assets. Its frozen lockfile resolved SvelteKit 3.4.0 and Svelte 5.59.1. All four Vite builds used separate clones, `pnpm install --frozen-lockfile`, and `pnpm build-bundle` in `packages/vite`. `link.sh` checks the app's resolved build and finds `prefetchImports` only in A, A2 and B and `activePrefetches` only in A and A2.

After one discarded warm-up, rotate A, A2, B, M through 10 rounds. Measure `/` and `/tutorial/svelte/welcome-to-svelte`, each with a fresh and a kept dependency cache. Each sample starts a new server, fetches the page once cold and twice warm, and records `fetchModule` calls after the cold request and again after both warm requests. `peak_rss_bytes` is macOS `/usr/bin/time -l`'s maximum resident set size for the Vite process through shutdown, not the sum across a process tree. The timing wrapper is used for all four builds.

## Results

| Page     | Cache | Cold B/A, median (min–max) | Cold A2/A, median (min–max) | Cold M/A, median (min–max) | Peak RSS B/A, paired median |
| -------- | ----- | -------------------------: | --------------------------: | -------------------------: | --------------------------: |
| `/`      | Fresh |        0.972 (0.926–1.033) |         0.996 (0.939–1.063) |        1.162 (1.128–1.221) |                       1.006 |
| `/`      | Kept  |        0.983 (0.955–1.073) |         1.023 (0.961–1.074) |        1.175 (1.139–1.260) |                       1.028 |
| Tutorial | Fresh |        0.986 (0.894–1.081) |         1.004 (0.910–1.043) |        1.135 (1.036–1.222) |                       1.017 |
| Tutorial | Kept  |        0.989 (0.935–1.039) |         1.003 (0.954–1.050) |        1.140 (1.052–1.162) |                       0.955 |

B's cold medians were 1.1–2.8% lower than A, but only 22/40 pairs were faster by more than the same-round A2/A deviation from 1. No B/A timing or RSS comparison cleared that control in the same direction in all 10 rounds. M was slower than A in 40/40 cold pairs and exceeded the same-round control in 39/40. On the tutorial with a kept cache, M's peak RSS was 5.2% lower by paired median and cleared the control in 10/10 rounds.

All 480 measured page requests returned HTTP 200. For each page, all 80 cold responses had the same SHA-256 after normalizing only SvelteKit's per-server `version` timestamp. No server errors or warnings were found; no kept-cache run logged forced re-optimization.

[Full timing, call-count and RSS summary](runs/summary.md) · [Paired summary](runs/paired-summary.md) · [Per-round ratios](runs/paired-ratios.csv) · [Measured samples](runs/results.jsonl) · [Discarded warm-up](runs/warmup.jsonl) · [Normalized HTML hashes](runs/html-sha256-normalized.txt) · [Server logs and RSS records](runs/server-logs-and-rss.tgz)

## Reproduce

Use the [earlier app setup](../mac-svelte.dev/README.md#reproduce). Copy this directory's harness files into `bench/mac-harness`, put the pinned app at `bench/app`, and put the pinned builds at `bench/vite-A`, `bench/vite-A2`, `bench/vite-B`, and `bench/vite-M`. On AC power with the Mac idle, use Node `v24.23.0`:

```sh
caffeinate -is bash bench/mac-harness/rounds.sh bench/warmup 0 0
node bench/mac-harness/check.mjs bench/warmup 0 0
caffeinate -is bash bench/mac-harness/rounds.sh bench/measured 1 10
node bench/mac-harness/check.mjs bench/measured 1 10
node bench/mac-harness/summarize.mjs bench/measured/results.jsonl
node bench/mac-harness/pair.mjs bench/measured
```
