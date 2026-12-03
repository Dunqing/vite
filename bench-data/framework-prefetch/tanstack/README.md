# tanstack.com: module runner prefetch (P1) with and without SSR pre-transform

2026-12-03, 4 vCPU cloud container, Node 24.22.3. Same app and pages as
`../../framework-pretransform/` (tanstack section), but every side runs a Vite build from source,
in Node and inside workerd.

## App

- TanStack/tanstack.com at 668a8e5. TanStack Start 1.168.60 (`@tanstack/react-start`), `@cloudflare/vite-plugin`
  1.62.5 (workerd: `ssr` plus auxiliary `recovery`, `og`, `starter` and `chat` workers). The app pins Vite ^8.0.16
  (8.0.16 installed). pnpm 11.1.0 (pinned), `pnpm install --frozen-lockfile`.
- Plain `vite dev` with `vite.config.ts` wrapped by `bench.vite.config.ts.tmpl`.
- No `.env.local`, offline data, no source changes; the same setup as the earlier pre-transform run.
- Pages: `/` (252,461 bytes) and `/blog` (272,331 bytes). All 60 samples (warm-up included) returned 200 with those sizes on every side.

## Builds

| Side | Build                                            | Pre-transform                                      |
| ---- | ------------------------------------------------ | -------------------------------------------------- |
| M    | vitejs/vite main 7ef42b1                         | off                                                |
| M2   | 7ef42b1, second worktree and build (A/A control) | off                                                |
| MP   | M's build                                        | `server.preTransformRequests: true` (`BENCH_PT=1`) |
| P    | P1 7dff772                                       | off                                                |
| PP   | P's build                                        | on                                                 |

P1 is `wip/module-runner-prefetch-issue-order` 7dff772: 7ef42b1 + b8094e0 (the module runner fetches a module's
static imports ahead of evaluation) + 7dff772 (stale-read fix). Each build: `pnpm install --frozen-lockfile`
(pnpm 12.23.0), then `../../node_modules/.bin/rolldown --config rolldown.config.ts` in `packages/vite`. Version
8.4.1 in all three. `dist/node/module-runner.js` contains `prefetchImports` in P and not in M or M2.

`link.sh` links the app's only resolved Vite package (`node_modules/.pnpm/vite@8.0.16_*/node_modules/vite`) to
the side's build before each sample and checks that `require.resolve('vite')` from the app returns that build.
The wrapper's `GET /__bench` also reports the realpath of the running Vite binary. Both match the side's build
in all 60 samples.

## How the workerd runner was swapped

`@cloudflare/vite-plugin` does not use the app's Vite runner in workerd. It loads
`dist/workers/runner-worker/module-runner.js` as the module `vite/module-runner` (for Vite >= 7.2). The shipped
file is a re-bundle of Vite 8.1.5's runner (its `#region` comment), not 8.3.4.

The raw build file `packages/vite/dist/node/module-runner.js` cannot be used as is. Vite 8.4.x's runner imports
`rolldown/experimental/runtime`, and workerd fails to start on both M and P:

```
service core:user:tanstack-com: Uncaught Error: No such module "workers/runner-worker/vite/rolldown/experimental/runtime".
  imported from "workers/runner-worker/vite/module-runner"
```

So each build's runner was re-bundled with that build's rolldown (1.3.4), which inlines the self-contained
`rolldown/experimental/runtime` (366 lines, identical in both builds). This is what Cloudflare does with its own
copy. The coordinator approved this change. Command, run in `packages/vite` of each worktree:

```
../../node_modules/.bin/rolldown dist/node/module-runner.js --format esm --platform neutral --file runner-<side>.workerd.js
```

| Bundle | md5                                                    | `prefetchImports` |
| ------ | ------------------------------------------------------ | ----------------- |
| M      | 61457ffef58924c11150b0c361dd04fe                       | no                |
| M2     | 61457ffef58924c11150b0c361dd04fe (byte-identical to M) | no                |
| P      | fd64b912acdc5654de67d83a113df30b                       | yes               |

The bundles export the same names, a superset of the shipped file's: `ssrRolldownRuntimeKey` is added. Before each
sample, `link.sh` copies the side's bundle over the plugin's file (the original is kept as `.orig`). It checks the
copy with `cmp` and checks `prefetchImports`. After each sample, `rounds.sh` records the file's md5 again. Each row's
`swap` field has both md5s, and they matched the side's bundle in all 60 samples. At the end, `link.sh orig`
restored the original Vite directory and runner file (8.1.5 `#region` header, no `.orig` left).

## Method

- Rounds 0-5, sides rotated per round (`SIDES[(round + k) % 5]`); round 0 is a warm-up and is discarded.
- Each side runs `/` and then `/blog`, with a fresh dev server per sample.
- Cold is the first request to the page. Ready is the time to Vite's "ready in". Peak RSS is VmHWM summed over the
  process tree, workerd included.
- The wrapper counts transforms and `fetchModule` calls per environment.
- `summ5.mjs` pairs each side with M per round. "Beyond A/A" means 1 − X/M > |M2/M − 1| in that round.
- **Dep-optimizer cache per side.** With one shared `node_modules/.vite`, switching builds made the next sample log
  "Re-optimizing dependencies because vite config has changed". This happened in all six environments, in every `/`
  sample of the first run (12 samples, rounds 0-1). That run was stopped. Its data is kept in
  `results-shared-cache.jsonl` and `logs-shared-cache.tgz`, and it is not used below.
  - The rerun sets `cacheDir: node_modules/.vite-bench-<side>` through `BENCH_CACHE_DIR` in the wrapper config. It
    starts again from warm-up round 0.
  - No log in the rerun contains "Re-optimizing" or "Forced re-optimization".

## Results (rounds 1-5; full output in `summary.txt`)

Cold first response, ratio vs M (median, min-max), and rounds faster than M beyond the A/A spread:

| Page    | M median | M2/M                | MP/M (pre-transform)     | P/M (prefetch)           | PP/M (both)              |
| ------- | -------- | ------------------- | ------------------------ | ------------------------ | ------------------------ |
| `/`     | 22.9 s   | 1.034 (0.971-1.060) | 0.946 (0.800-0.998), 2/5 | 0.774 (0.737-0.916), 5/5 | 0.854 (0.681-0.932), 5/5 |
| `/blog` | 23.2 s   | 1.031 (0.940-1.113) | 0.874 (0.722-0.905), 4/5 | 0.794 (0.695-0.917), 5/5 | 0.786 (0.760-0.836), 5/5 |

- Side medians, `/`: M 22.9 s, M2 23.7 s, MP 21.4 s, P 19.1 s, PP 18.2 s. `/blog`: 23.2, 24.6, 19.4, 18.2, 18.6 s.
- PP vs P: 0.978 (0.924-1.190) on `/` and 1.018 (0.828-1.202) on `/blog`. Adding pre-transform to the prefetch
  is not distinguishable from noise.
- Ready vs M: MP 0.940 / 0.946, P 0.940 / 0.933, PP 0.910 / 0.917. A/A: 1.014 / 1.004.
- Peak RSS vs M (M is about 3.0 GiB): MP 1.048 / 1.080, P 1.081 / 1.076, PP 1.065 / 1.067. A/A: 1.005 / 0.996.
- `fetchModule` calls (`ssr`), medians:
  - `/`: M, M2 and MP ~7,391; P 7,003-7,083; PP 7,159-7,183.
  - `/blog`: M, M2 and MP ~7,196; P 6,814-6,916; PP 6,961-6,999.
  - Other environments make no `fetchModule` calls through the server.
- Transforms are identical on M, M2, MP and P: `ssr` 2,608 / 2,555, `chat` 128, `starter` 52, `og` 30, `recovery` 4.
  PP has one `ssr` transform fewer in every sample (2,607 / 2,554). The module was not identified, because the
  harness counts transforms without listing ids.
- No error lines in any log of the rerun, and no "Pre-transform error" lines.

## Compared with the earlier pre-transform run

The earlier run (`../../framework-pretransform/tanstack/`) used the app's installed Vite 8.0.16 and Cloudflare's
shipped 8.1.5 runner. M there was ~29.9 s cold on `/`, and pre-transform gave 0.80×. Here, main 8.4.1 with its own
runner is ~23 s, and pre-transform alone gives 0.95× on `/` and 0.87× on `/blog`. Both the server and the runner
differ between the two runs, so the two runs' numbers are not comparable with each other. Only ratios within one
run are.

## Files

- `results.jsonl`: rerun (per-side cache), rounds 0-5, 60 rows. Each row has a `swap` field (build, resolved Vite,
  runner md5 before and after).
- `summary.txt`: `node summ5.mjs results.jsonl`.
- `logs.tgz`: dev server logs of the rerun.
- `results-shared-cache.jsonl`, `logs-shared-cache.tgz`: the stopped first run with a shared cache (rounds 0-1).
  Confounded.
- `rounds.sh`, `run-one.mjs`, `link.sh`, `bench.vite.config.ts.tmpl`, `summ5.mjs`: the harness. It was run from
  `/home/user/bench/gen` with the worktrees at `/home/user/bench/vite-{M,M2,P}` and the app at `/home/user/bench/app`.
  `run-one.mjs` is the earlier harness with the side names added. The template adds `BENCH_CACHE_DIR` and the Vite
  realpath to `/__bench`.
