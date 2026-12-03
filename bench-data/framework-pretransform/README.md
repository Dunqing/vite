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
