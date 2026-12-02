# svelte.dev dev SSR: module runner prefetch, final commit bb7b803

Re-run of `ssr-svelte.dev/` on branch `wip/module-runner-prefetch-data`
(`a6efe51`, which measured `69a00a8`), with the same scripts and method, on the
squashed final commit of the change.

App: [sveltejs/svelte.dev](https://github.com/sveltejs/svelte.dev) at
`7fb7bc77f670eab419ca992eccc2b8d7b01138f6`, `apps/svelte.dev`, SvelteKit 3.4.1,
Svelte 5.59.2, Node 24.23.0 (the app's devEngines runtime), pnpm install with
`npm_config_manage_package_manager_versions=false`.
`src/routes/_home/Supporters/contributors.{js,jpg}` needs a GitHub token to
generate; it is a copy of `donors.{js,jpg}`. `scripts/update.js` and
`scripts/create-tutorial-zip` otherwise ran normally.

`bench.config.ts` wraps the app's `vite.config.ts` and counts
`environments.ssr.fetchModule` calls.

## Builds

Each built with `./node_modules/.bin/rolldown --config rolldown.config.ts` in
`packages/vite`, all worktrees sharing one `node_modules` (identical lockfile);
build logs in `runs/builds/`:

- A: vitejs/vite main `342ad04` (the branch's base), worktree `vite-main`
- A2: `342ad04` again, separate worktree `vite-main2` and build (A/A control)
- B: Dunqing/vite `feat/module-runner-prefetch` `bb7b803` (one commit on `342ad04`)

`link.sh` swaps both resolved `vite@8.4.0` dirs in the app's `.pnpm` store for a
symlink to the build.

## Method

`rounds.sh` runs a discarded warm-up round 0 (`runs/warmup.jsonl`), then 10
rounds; the side order rotates each round. Per side and page: one fresh
`vite dev` process with `node_modules/.vite` removed (`fresh`) and one with it
kept (`kept`). Each process (`run-one.mjs`) times the first SSR response (cold),
then the same request twice (warm). Pages: `/` (1,625 modules through the
runner) and `/tutorial/svelte/welcome-to-svelte` (1,764). 4 vCPU cloud VM,
otherwise idle.

## Results (10 rounds, median and min–max, ms)

Cold first response:

| page     | dep cache | A (main)         | A2 (main again)  | B (bb7b803)      | B/A paired median | A2/A paired median |
| -------- | --------- | ---------------- | ---------------- | ---------------- | ----------------- | ------------------ |
| `/`      | fresh     | 4663 (4421–4779) | 4502 (4218–5098) | 3549 (3235–3937) | 0.754             | 0.961              |
| `/`      | kept      | 4727 (4456–5050) | 4700 (4301–4983) | 3664 (3405–4170) | 0.769             | 1.016              |
| tutorial | fresh     | 6188 (5703–6691) | 5929 (5159–6801) | 5094 (4083–5441) | 0.830             | 0.981              |
| tutorial | kept      | 6386 (5830–6601) | 6349 (5894–6790) | 5131 (4744–5769) | 0.812             | 1.005              |

Warm requests (2nd/3rd on the same server, 13–44 ms) and server ready time show
no difference. Full table: `summary.md`.

`fetchModule` calls before the first response: A and A2 2,037 (`/`) and 2,337
(tutorial) every run. B: `/` 1,978–1,990; tutorial is bimodal, 7 runs at
2,276–2,289 and 13 at 2,359–2,441 (above main). Unique ids are the same on every
side (1,625 / 1,764). The earlier `69a00a8` run had B at 1,976–1,988 and
2,258–2,268.

Render check: the cold HTML of all 60 runs per page is byte-identical once
SvelteKit's per-server `version: "<timestamp>"` is normalized
(`runs/html-md5-normalized.txt`; same hashes as the `69a00a8` run). Server logs
(`runs/server-logs.tgz`, warm-up included) have no errors or warnings on any side.
