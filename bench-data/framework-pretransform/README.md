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

## tanstack.com (TanStack Start)

TanStack/tanstack.com at 668a8e5 (~2,000 files under `src`, ~3,070 tracked). TanStack Start 1.168.60 (`@tanstack/react-start`),
`@cloudflare/vite-plugin` 1.62.5 (workerd: `ssr` plus auxiliary `recovery`, `og`, `starter` and `chat` workers), Vite 8.0.16,
Node 24.23.0, pnpm 11.1.0 (pinned). Plain `vite dev` with `vite.config.ts`; harness scripts above, unchanged. Pages: `/` and
`/blog` (both 200 in every sample, local content-collections data, no docs fetched from GitHub). Results in `tanstack/`.

No local workarounds: no `.env.local` (the README says none is needed), so Workers AI remote bindings, Hyperdrive and the
database are off and wrangler warns about missing `SESSION_SECRET`, `ENCRYPTION_KEY`, `DATABASE_URL`, `GITHUB_AUTH_TOKEN`.
Redact is on (the default). Sentry's Vite plugin is only added for production builds.

- Cold `/`: on/off 0.795 (0.742-0.819), A/A 0.995 (0.976-1.023), faster beyond A/A in 5/5 (medians 29.9 s off, 24.1 s on).
- Cold `/blog`: on/off 0.812 (0.775-0.855), A/A 1.032 (0.989-1.075), 5/5 (29.3 s off, 23.9 s on).
- Ready: 0.889 and 0.923 (A/A 0.987, 1.053). Peak RSS: 1.005 and 0.984 (A/A 0.972, 1.003), about 3.3 GiB.
- Transforms identical on and off (`ssr` 2609 / 2556, `chat` 128, `starter` 52, `og` 30, `recovery` 4); no wasted
  transforms. No `Pre-transform error` lines in any log.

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
