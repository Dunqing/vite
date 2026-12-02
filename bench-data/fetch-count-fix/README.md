# svelte.dev dev SSR: fetchModule count fix for module runner prefetch

Follow-up to `ssr-svelte.dev-bb7b803/`. On the tutorial page, `bb7b803` sent
more `fetchModule` requests than main in most runs. This directory measures the
fix, Dunqing/vite `feat/module-runner-prefetch` `4fbc804` (one commit on vitejs/vite
`342ad04`), against main and `bb7b803`, using the same scripts and method.

## Cause

A module fetched by one load (`runner.import()` or a dynamic import) can be
evaluated by another. SvelteKit imports a page's layout and page nodes as
separate concurrent `runner.import()` calls that share modules. When load L
fetches module M, M's static imports are fetched ahead into L's map, keyed by
M's fetch result. If load P imports M while that fetch is in flight, it shares
the fetch (`concurrentModuleNodePromises`). If P's evaluation reaches M first,
`directRequest` then looked up M's prefetched imports in P's map, found nothing,
and sent a request for each import edge in M's subtree. Those requests are
`cached: true` checks for modules that L had already fetched ahead, so they are
extra.

Evidence:

- Synthetic test (`server-prefetch.spec.ts`, layout and page sharing a
  subtree): `bb7b803` makes 28–31 calls, `prefetch: false` makes 23, and the
  fix makes 21. With logging, the shared module was fetched in load 3 (page)
  and evaluated in load 2 (layout), and every module below it was evaluated
  with no prefetched map.
- svelte.dev, per-URL call log (`diag/`, tutorial page, kept dep cache, 3 runs
  per side): a high-count `bb7b803` run (2,411) asked for 136 URLs one extra
  time each, compared with a low-count run (2,279). All 138 extra calls were
  `cached: true`. Most are the eager globs in `src/lib/server/content.ts`
  (`generated/registry/*.json?raw`, `content/**/*.md?url`). Compared with main,
  the fix asked for no URL more often (`urls_more: 0`).

Fix: the runner records which load fetched each module
(`fetchedIn: WeakMap<ResolvedResult, ModuleLoad>`). `directRequest` uses that
load's prefetched imports and checks that the load is still in progress, even
when another load evaluates the module. A load still never uses a result
fetched ahead after the load that fetched it settled. One load can't keep
another load's results alive.

## Setup

App: [sveltejs/svelte.dev](https://github.com/sveltejs/svelte.dev) at
`7fb7bc77f670eab419ca992eccc2b8d7b01138f6`, `apps/svelte.dev`. Installed as in
the earlier runs: `npm_config_manage_package_manager_versions=false pnpm install`
(pnpm 10.28.0), which re-resolves the lockfile to SvelteKit 3.4.1, Svelte
5.59.2, vite 8.4.0 and Node 24.23.0 (the app's devEngines runtime).
`svelte.dev-install.diff.gz` holds the resulting `package.json` and
`pnpm-lock.yaml` diff. A pnpm 12 install keeps the committed lockfile instead
(SvelteKit 3.4.0, Node 24.22.3), so these runs did not use it.
`contributors.{js,jpg}` is a copy of `donors.{js,jpg}`.
`bench.config.ts` wraps `vite.config.ts` and counts
`environments.ssr.fetchModule` calls.

## Builds

Each side was built with `./node_modules/.bin/rolldown --config rolldown.config.ts` in
`packages/vite`, with one worktree per side and `pnpm install --frozen-lockfile`
in each. Logs are in `builds/`.

- A: vitejs/vite main `342ad04`, worktree `vite-main`
- A2: `342ad04` again, worktree `vite-main2`, separate build (A/A control)
- B: `bb7b803`, worktree `vite-bb`
- C: `4fbc804` (the fix), checkout `vite`

`link.sh` points both resolved `vite@8.4.0` dirs in the app's `.pnpm` store at
the side's build.

## Method

`rounds.sh` runs a discarded warm-up round 0 (`runs/warmup.jsonl`), then 10
rounds with the order of the four sides rotating each round. For each side and
page, it starts one fresh `vite dev` process with `node_modules/.vite` removed
(`fresh`) and one with it kept (`kept`). In each process, `run-one.mjs` times
the first SSR response (cold), then the same request twice more (warm). Pages are
`/` and `/tutorial/svelte/welcome-to-svelte`. The machine is a 4 vCPU cloud VM,
otherwise idle, and Node is 24.23.0.

## Results (10 rounds, all numbers from this run)

`fetchModule` calls before the first response (20 runs per side and page):

| page     | A, A2 (main `342ad04`) | B (`bb7b803`)                 | C (fix `4fbc804`) |
| -------- | ---------------------- | ----------------------------- | ----------------- |
| `/`      | 2,037                  | 1,980–1,989                   | 1,979–1,989       |
| tutorial | 2,337                  | 2,278–2,419; 15 of 20 > 2,337 | 2,256–2,264       |

Unique ids were the same on every side (1,625 / 1,764). The earlier `69a00a8`
run measured 1,976–1,988 and 2,258–2,268.

Cold first response, median (min–max) ms, and paired per-round median ratios:

| page     | cache | A                | A2               | B                | C                | B/A   | C/A   | C/B   | A2/A  |
| -------- | ----- | ---------------- | ---------------- | ---------------- | ---------------- | ----- | ----- | ----- | ----- |
| `/`      | fresh | 5356 (4866–6924) | 5007 (4559–5306) | 3678 (3503–4132) | 3984 (3336–4266) | 0.686 | 0.719 | 1.029 | 0.917 |
| `/`      | kept  | 5757 (5406–6232) | 5615 (5079–6669) | 4201 (3886–4437) | 4406 (3948–4713) | 0.735 | 0.751 | 1.052 | 0.955 |
| tutorial | fresh | 6720 (6270–7163) | 6699 (6217–7406) | 5435 (4924–5618) | 5448 (5222–5918) | 0.800 | 0.825 | 1.019 | 1.008 |
| tutorial | kept  | 7345 (6688–7540) | 7339 (6890–7964) | 5666 (5321–6161) | 5613 (5252–7565) | 0.792 | 0.780 | 0.991 | 1.012 |

C and B are within noise of each other: C/B is 0.99–1.05, and the A/A control
varies by up to 8% on `/`. Warm requests and server ready time show no
difference. The full table is in `runs/summary.md`.

Render check: on each page, the cold HTML of all 80 runs is byte-identical once
SvelteKit's `version: "<timestamp>"` is normalized
(`runs/html-md5-normalized.txt`). The hashes match the earlier runs. Server logs
(`runs/server-logs.tgz`, warm-up included) contain no errors or warnings.
