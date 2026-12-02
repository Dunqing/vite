# svelte.dev dev SSR: SSR `preTransformRequests` vs module runner prefetch

Measured 2026-12-02, 17:55:12–18:21:48 UTC (warm-up round 0 included). Claude Code cloud container: 4 vCPU Intel Xeon @ 2.10GHz, 16 GB RAM, Linux 6.18.44, otherwise idle. Node `v24.22.3` (the app's devEngines asks for `^24`), pnpm `12.23.0`.

| Input                                                                   | Revision                                   |
| ----------------------------------------------------------------------- | ------------------------------------------ |
| sveltejs/svelte.dev (`apps/svelte.dev`), SvelteKit 3.4.0, Svelte 5.59.1 | `7fb7bc77f670eab419ca992eccc2b8d7b01138f6` |
| M: vitejs/vite main                                                     | `7ef42b169dafe5a7cf776f4295c7cf3d430fd3e4` |
| M2: same commit, separate clone and build (A/A control)                 | `7ef42b169dafe5a7cf776f4295c7cf3d430fd3e4` |
| MP: the M build with `environments.ssr.dev.preTransformRequests: true`  | `7ef42b169dafe5a7cf776f4295c7cf3d430fd3e4` |
| B: Dunqing/vite `feat/module-runner-prefetch`                           | `e06f75a4c8394cd6d24d7d3147d99f2d8f983212` |
| BP: the B build with `environments.ssr.dev.preTransformRequests: true`  | `e06f75a4c8394cd6d24d7d3147d99f2d8f983212` |

Each Vite checkout (three clones: M, M2, B) was installed with `pnpm install --frozen-lockfile` and built with `node_modules/.bin/rolldown --config rolldown.config.ts` in `packages/vite`. `link.sh` symlinks both of the app's resolved `vite` packages to the build and checks that its `dist/node/module-runner.js` contains `prefetchImports` only for B and BP. `bench.config.ts` wraps the app's `vite.config.ts`, sets the SSR option when `BENCH_SSR_PRETRANSFORM=1` (MP and BP), logs `server.environments.ssr.config.dev.preTransformRequests` once per server and returns it from `/__bench`; `check.mjs` confirms it was `true` for every MP and BP sample and `false` for the rest. The app was installed with pnpm 12.23.0 (the global 10.x pnpm rejects its lockfile); `contributors.{js,jpg}` are copies of `donors.{js,jpg}`.

After one discarded warm-up, rotate M, M2, MP, B, BP through 8 rounds. Measure `/` and `/tutorial/svelte/welcome-to-svelte`, each with a fresh and a kept dependency cache. Each sample starts a new server, fetches the page once cold and twice warm, and records SSR `fetchModule` calls after the cold request. Peak RSS is the Vite process's `VmHWM` from `/proc/<pid>/status`, read after the warm requests just before SIGTERM.

## Results

Cold first response, ms, median (min–max) over 8 rounds:

| Page     | Cache |                M |               M2 |               MP |                B |               BP |
| -------- | ----- | ---------------: | ---------------: | ---------------: | ---------------: | ---------------: |
| `/`      | Fresh | 4454 (4152–4782) | 4406 (4157–4690) | 3020 (2848–3321) | 2943 (2695–3086) | 3011 (2861–3159) |
| `/`      | Kept  | 4654 (4402–5273) | 4567 (4388–5573) | 3196 (3102–3499) | 3162 (3026–3324) | 3298 (3067–3572) |
| Tutorial | Fresh | 5861 (5376–6265) | 5803 (5291–6389) | 4319 (4136–4546) | 4306 (4142–4512) | 4297 (4013–4555) |
| Tutorial | Kept  | 6054 (5902–7200) | 6164 (5774–6726) | 4407 (4235–4933) | 4470 (4210–4680) | 4505 (4358–4862) |

Paired per-round cold ratios against M, median (min–max); every MP, B and BP pair was faster than M by more than that round's |M2/M − 1| (8/8 in all four groups):

| Page     | Cache |                MP/M |                 B/M |                BP/M |                M2/M | MP's share of B's gain |
| -------- | ----- | ------------------: | ------------------: | ------------------: | ------------------: | ---------------------: |
| `/`      | Fresh | 0.684 (0.646–0.720) | 0.648 (0.599–0.695) | 0.672 (0.636–0.709) | 0.982 (0.937–1.020) |                    90% |
| `/`      | Kept  | 0.682 (0.619–0.783) | 0.673 (0.621–0.743) | 0.713 (0.634–0.766) | 0.997 (0.942–1.057) |                    98% |
| Tutorial | Fresh | 0.739 (0.672–0.812) | 0.738 (0.696–0.782) | 0.737 (0.712–0.766) | 1.011 (0.884–1.056) |                   100% |
| Tutorial | Kept  | 0.720 (0.658–0.782) | 0.744 (0.624–0.765) | 0.730 (0.615–0.793) | 1.013 (0.855–1.097) |                   109% |

MP gets 90–109% of B's cold reduction. Paired B/MP medians are 0.974, 0.992, 1.006 and 1.002; only `/` fresh had B ahead in all 8 rounds, by 2.6%, which is within the M2/M spread (0.937–1.020), so no B vs MP difference is established. BP is not faster than either alone. Warm requests and server-ready time show no consistent difference beyond the control.

`fetchModule` calls before the first response: M, M2 and MP 2,037 (`/`) and 2,337 (tutorial) every run. On `/`, B and BP make 1,981–1,989. On the tutorial they are bimodal, about 2,263 or about 2,760 (up to 2,969) with the same 1,764 unique ids, so B's prefetch sometimes fetches about 500 modules twice. Peak RSS: MP is +1–4% vs M (beyond control in 5/8 and 7/8 rounds on `/`); B and BP on the tutorial with a kept cache are +7.7% and +8.2% (8/8 rounds).

All 480 measured page requests returned HTTP 200. For each page all 40 cold responses had the same SHA-256 after normalizing SvelteKit's per-server `version` timestamp. No server errors or warnings; no kept-cache run logged forced re-optimization.

[Full table](runs/summary.md) · [Paired table, all metrics](runs/paired-summary.md) · [Per-round ratios](runs/paired-ratios.csv) · [Samples](runs/results.jsonl) · [Discarded warm-up](runs/warmup.jsonl) · [HTML hashes](runs/html-sha256-normalized.txt) · [Server logs and /proc status](runs/server-logs-and-rss.tgz)

## Reproduce

Put the pinned app at `bench/app`, the builds at `bench/vite-M`, `bench/vite-M2`, `bench/vite-B`, and this directory's scripts at `bench/harness`. With Node 24 on `PATH`:

```sh
bash bench/harness/rounds.sh $PWD/bench/warmup 0 0
bash bench/harness/rounds.sh $PWD/bench/measured 1 8
node bench/harness/check.mjs bench/measured 1 8
node bench/harness/summarize.mjs bench/measured/results.jsonl 8
node bench/harness/pair.mjs bench/measured 8
```

`rounds.sh` skips samples already in `results.jsonl`, so an interrupted run resumes.
