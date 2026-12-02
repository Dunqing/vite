# svelte.dev dev SSR: module runner prefetch

App: [sveltejs/svelte.dev](https://github.com/sveltejs/svelte.dev) at
`7fb7bc77f670eab419ca992eccc2b8d7b01138f6`, `apps/svelte.dev`, SvelteKit 3.4.1,
Svelte 5.59.2, Node 24.23.0 (the app's devEngines runtime), pnpm install with
`npm_config_manage_package_manager_versions=false`.

SvelteKit 3 renders dev SSR through `server.environments.ssr.runner`
(`@sveltejs/kit/src/runner.js`, `get_runner`), Vite's `ModuleRunner`, so every
route module, Svelte component and `noExternal` package goes through
`fetchModule`. `bench.config.ts` wraps the app's `vite.config.ts` and counts
`environments.ssr.fetchModule` calls.

`src/routes/_home/Supporters/contributors.{js,jpg}` is generated from the
GitHub API with a token; it was stubbed with copies of `donors.{js,jpg}` so `/`
renders. `scripts/update.js` otherwise ran normally.

## Builds

Each built with `./node_modules/.bin/rolldown --config rolldown.config.ts` in
`packages/vite`, same `node_modules` (identical lockfile):

- A: vitejs/vite main `342ad04` (the branch's base)
- A2: `342ad04` again, a second worktree and build (A/A control)
- B: Dunqing/vite `feat/module-runner-prefetch` `69a00a8`

`link.sh` swaps both resolved `vite@8.4.0` dirs in the app's `.pnpm` store for a
symlink to the build.

## Method

`rounds.sh` runs 10 rounds (plus a discarded warm-up round 0,
`runs/warmup.jsonl`); the side order rotates each round. Per side and page:
one fresh `vite dev` process with `node_modules/.vite` removed (`fresh`: deps
re-optimized at startup) and one with it kept (`kept`: second server start; Vite
has no persistent transform cache, so transforms still run). Each process
(`run-one.mjs`) times the first SSR response (cold, all transforms included),
then the same request twice (warm). Pages: `/` (1,625 modules through the
runner) and `/tutorial/svelte/welcome-to-svelte` (1,764). 4 vCPU cloud VM,
otherwise idle.

## Results (10 rounds, median and min–max, ms)

Cold first response:

| page | dep cache | A (main) | A2 (main again) | B (prefetch) | B/A paired median |
|---|---|---|---|---|---|
| `/` | fresh | 4211 (3823–5967) | 4223 (3822–5528) | 3446 (2808–4078) | 0.788 |
| `/` | kept | 4347 (3968–5578) | 4358 (3966–5132) | 3555 (3138–4173) | 0.846 |
| tutorial | fresh | 6047 (5141–7215) | 5825 (5385–6565) | 4767 (4046–5308) | 0.777 |
| tutorial | kept | 5916 (5451–7017) | 6060 (5373–6727) | 4954 (4619–5648) | 0.833 |

A2/A paired medians: 0.94–1.02. Warm requests (2nd/3rd on the same server,
14–44 ms) and server ready time show no difference. Full table: `summary.md`.

`fetchModule` calls before the first response: A and A2 2,037 (`/`) and 2,337
(tutorial) every run; B 1,976–1,988 and 2,258–2,268. Unique ids are the same on
every side (1,625 / 1,764), so prefetching adds no requests.

Render check: the cold HTML of all 60 runs per page is byte-identical once
SvelteKit's per-server `version: "<timestamp>"` is normalized
(`runs/html-md5-normalized.txt`). Server logs (`runs/server-logs.tgz`) have no
errors or warnings on any side.
