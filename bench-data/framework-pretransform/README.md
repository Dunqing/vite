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

## React Router: remix-run/react-router-website (`react-router/`)

Commit 8186f93, React Router 8.5.0 (`@react-router/dev` 8.5.0, `splitRouteModules: "enforce"`, `unstable_optimizeDeps`),
Vite 8.0.8, Node 24.22.3, pnpm 11.4.0. Plain `vite dev` with the same wrapper config (no new harness mode). Pages: `/`
(splash) and `/local/home` (a docs page rendered from a local `remix-run/react-router` clone at e6d2074 via
`LOCAL_REPO_RELATIVE_PATH=../react-router`). All samples 200, rounds 1-5 (round 0 discarded).

Local workaround so it runs offline and without a GitHub token: `offline-fixtures.patch` makes the release-list
(`tags.ts`) and npm/GitHub stats (`stats/index.tsx`) caches return fixed data when `BENCH_OFFLINE=1`; every page
otherwise calls the GitHub API on a fresh server. Docs pages without the `/local/` prefix download a GitHub tarball,
so they are not measured. Env: `SESSION_SECRET=bench LOCAL_REPO_RELATIVE_PATH=../react-router BENCH_OFFLINE=1`.

Result: the app is too small to show anything. About 70 SSR transforms per page. Cold on/off is 0.91 for `/`
(2/5 rounds beyond the A/A spread) and 0.94 for `/local/home` (1/5). Both are inside the off2/off spread.
Transform and fetch counts are identical on and off, and there are no "Pre-transform error" lines. RSS on/off is
0.98 / 1.05, and ready-time differences are within noise.

No larger open-source React Router framework-mode app on Vite 8 that runs offline was found. epicweb-dev/epic-stack
(893610d) and kentcdodds/kentcdodds.com (f5a3463) are on Vite 7. remix-run/remix-website (f1b8076) is Remix 3 with
no Vite.
