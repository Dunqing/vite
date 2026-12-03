# Real apps: SSR `preTransformRequests` off vs on

2026-12-03, same container as `../waterfall-analysis` (4 vCPU). Node 24.23.0. Each app runs its own installed Vite.
Sides per round, rotated: `off` (default), `off2` (A/A control), `on`. `on` sets `server.preTransformRequests: true`
through a wrapper config, which is the fallback for every environment without its own setting, as vitejs/vite#24094
makes the default. Every sample is a fresh dev server, already-optimized deps (warm-up round 0 not kept). Cold is
the first request to the page; peak RSS is VmHWM summed over the dev server's process tree (workerd included).
`run-one.mjs` also counts transforms and `fetchModule` calls per environment. Summaries: `summ.mjs`.

| App                                                           | Framework, dev runtime                                                                                                             | Commit  | Vite  |
| ------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------- | ------- | ----- |
| saas: LubomirGeorgiev/cloudflare-workers-nextjs-saas-template | vinext 1.4.6, `@cloudflare/vite-plugin` 1.70.1 (workerd), `CLOUDFLARE_VITE_FORCE_LOCAL=true`                                       | c2d247d | 8.3.8 |
| astro: withastro/docs                                         | Astro 7.4.2                                                                                                                        | 42e4d7f | 8.3.5 |
| elk: elk-zone/elk                                             | Nuxt 4.7.0 (forked server, Nuxt's own runner); `unocss` and `@unocss/preset-mini` 66.5.2 added locally (not hoisted under pnpm 12) | dd8bd81 | 8.4.0 |

saas `/en/docs` samples are 307 redirects and are excluded from conclusions; `/` is the measured page.

## solid: solidjs/solid-docs

Commit 6c3aad6. SolidStart 2.0.0 with Nitro 3.0.260610-beta (`nitro/vite`; the SSR app runs in Nitro's dev worker
through a Vite module runner), `@kobalte/solidbase` 0.6.13, Vite 8.2.4 (the project's own). Node 24.22.3, pnpm 11.20.0
(pinned), `pnpm install --frozen-lockfile`. Plain `vite dev`, so the default `run-one.mjs` mode; no source changes.
Pages: `/` and `/concepts/signals`, both 200 in every kept sample. Rounds 1-5 kept (round 0 discarded).

Local workaround: Nitro's dev worker starts importing the SSR entry eagerly once Vite is ready, and a request waits
at most ~3.1 s (backoff 100-1600 ms) for it before failing with 500 `Vite environment "ssr" is unavailable`. Every
`off`/`off2` first request hit that. `BENCH_RETRY_UNAVAILABLE=1` makes cold the time until the first response that is
not that error (`cold_retries` counts retries). Because Nitro polls with a doubling backoff, cold times here are
quantized by up to ~1.6 s. `BENCH_DELAY_MS=10000` (results-delay10s.jsonl) waits 10 s after ready before the first
request, so the entry is already loaded and only page-specific work is timed.

| solid, rounds 1-5         | cold on/off, median (range) | off2/off            | on faster beyond A/A | ready on/off | RSS on/off |
| ------------------------- | --------------------------- | ------------------- | -------------------- | ------------ | ---------- |
| `/` immediate             | 0.738 (0.670-0.759)         | 0.984 (0.930-1.009) | 5/5                  | 1.036        | 1.020      |
| `/concepts/signals`       | 0.761 (0.741-0.817)         | 1.057 (0.993-1.117) | 5/5                  | 1.018        | 1.029      |
| `/` 10 s delay            | 1.116 (1.033-1.183)         | 0.955 (0.928-1.096) | 0/5                  | 1.015        | 1.024      |
| `/concepts/signals` delay | 0.990 (0.937-1.187)         | 0.993 (0.908-1.128) | 1/5                  | 1.053        | 1.025      |

Immediate cold medians: `/` off 5933 ms, on 4357 ms; `/concepts/signals` off 6333 ms, on 4869 ms. Off needed one
retry in every sample, on in 2 of 10. The whole gain is in loading the SSR entry, which imports every route (the SSR
transform count is 242 on both pages); once it is loaded, pre-transform does not speed up rendering a page.
Transforms: ssr 242 off, 244 on; nitro 54 both. The 2 extra SSR transforms are `@solidjs/start/dist/client/mount.js`
and `client/StartClient.jsx`, reached from `src/entry-client.tsx` through the SSR `?assets` manifest module and never
used by the SSR runner (found with a one-off copy of the plugin that lists ids; not in the committed template).
No "Pre-transform error" lines; the only error lines in the logs are the Nitro 503s above.
