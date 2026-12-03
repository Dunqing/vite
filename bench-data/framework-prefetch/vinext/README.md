# vinext template: module runner prefetch (P1) vs main, with and without pre-transform

2026-12-03, 4 vCPU cloud container, Node 22.23.5.

App: LubomirGeorgiev/cloudflare-workers-nextjs-saas-template at c2d247d. vinext 1.4.6, `@cloudflare/vite-plugin`
1.70.1 (rsc and ssr run in workerd), pinned Vite 8.3.8 (replaced by the builds below). Installed with pnpm 12.23.0
`--frozen-lockfile`; drizzle-kit and skills build scripts left unapproved. Env: `CLOUDFLARE_VITE_FORCE_LOCAL=true`.

## Builds and sides

One worktree and build per row (`build.sh`: `pnpm install --frozen-lockfile`, then
`../../node_modules/.bin/rolldown --config rolldown.config.ts` in `packages/vite`):

| Build | Commit                                                        | Vite  | `prefetchImports` in `dist/node/module-runner.js` |
| ----- | ------------------------------------------------------------- | ----- | ------------------------------------------------- |
| M     | 7ef42b1 (vitejs/vite main)                                    | 8.4.1 | no                                                |
| M2    | 7ef42b1, second worktree and build (A/A control)              | 8.4.1 | no                                                |
| P     | 7dff772 = 7ef42b1 + b8094e0 (runner prefetch) + 7dff772 (fix) | 8.4.1 | yes                                               |

Sides, rotated per round: M, M2, MP (M + pre-transform), P, PP (P + pre-transform). Pre-transform =
`server.preTransformRequests: true` from the wrapper config (`BENCH_PT=1`). Warm-up round 0 discarded, rounds 1-5 kept.
Fresh `vite dev` per sample. Pages: `/` and `/docs/authentication` (both 200 on every side). The default locale has no
prefix, so `/en/...` paths are 307 redirects; `/blog` and `/docs` return 500 because the local D1 isn't migrated.

## How Vite and the workerd runner were swapped (`link.sh`)

- Every `node_modules/.pnpm/vite@*/node_modules/vite` of the app (one: vite@8.3.8) is replaced by a symlink to the
  side's `packages/vite`. Per sample, `link.sh` checks that the app, vinext and `@cloudflare/vite-plugin` all resolve
  `vite` to that build's `dist/node/index.js`. Each row's `verify` field records it.
- workerd does not use Vite's runner from `node_modules`. The plugin loads its own
  `dist/workers/runner-worker/module-runner.js` (a self-contained re-bundle of Vite 8.3.4's runner) as the single module
  `workers/runner-worker/vite/module-runner`. Vite's own `dist/node/module-runner.js` can't replace it as is, for either build:
  it imports `rolldown/experimental/runtime`, which workerd can't resolve:
  ```
  AssertionError [ERR_ASSERTION]: Unexpected error: no match for module: rolldown/experimental/runtime.
  Uncaught Error: No such module "workers/runner-worker/vite/rolldown/experimental/runtime".
    imported from "workers/runner-worker/vite/module-runner"
  MiniflareCoreError [ERR_RUNTIME_FAILURE]: The Workers runtime failed to start.
  ```
- So each build's runner is re-bundled with that build's rolldown, with the import inlined, and that file is swapped in:
  `cd vite-X/packages/vite && ../../node_modules/.bin/rolldown dist/node/module-runner.js --format esm --platform neutral --file module-runner-X.js`.
  md5: M `61457ffef58924c11150b0c361dd04fe`, M2 `61457ffef58924c11150b0c361dd04fe` (byte-identical to M), P
  `fd64b912acdc5654de67d83a113df30b`. Only P's contains `prefetchImports`. The md5 of the swapped file is checked
  and recorded per sample (`verify.cf_runner_md5`).
- The plugin's runner file is hardlinked into the pnpm store, so `link.sh` removes it before copying. An earlier in-place
  copy overwrote the store file; its original content was restored and checked against its sha512 name.
- `link.sh orig` restored the original Vite and runner after the run.

## Dependency-optimizer cache per side

With the app's single cache (`cacheDir: node_modules/.vite-vinext`), switching the linked build made Vite log
"Re-optimizing dependencies because vite config has changed" in the next sample. That happened in the first run's
warm-up round; it was stopped after 3 samples (`results-shared-cache-aborted.jsonl`, logs in `logs.tgz`). The run
below gives each side its own cache, `node_modules/.vite-bench-<side>`, set by the wrapper's `config` hook (`/__bench`
reports the effective `cacheDir` per sample). It started with a fresh warm-up round. No measured sample re-optimized.

## Results (`results.jsonl`, `summary.txt`)

Cold = first request after "ready". Ratios are per round vs M, median (min-max) over 5 rounds. "Beyond A/A" counts
the rounds where a side beats M by more than that round's |M2/M - 1|.

| Page                   | M cold median | M2/M                | MP/M                     | P/M                      | PP/M                         |
| ---------------------- | ------------- | ------------------- | ------------------------ | ------------------------ | ---------------------------- |
| `/`                    | 33.1 s        | 0.988 (0.942-1.047) | 0.826 (0.778-0.875), 5/5 | 0.778 (0.732-0.803), 5/5 | **4.231 (2.640-4.655), 0/5** |
| `/docs/authentication` | 5.7 s         | 1.004 (0.913-1.066) | 0.948 (0.805-1.085), 1/5 | 0.843 (0.792-0.889), 5/5 | 0.807 (0.774-0.881), 5/5     |

| Page                   | Ready: M2, MP, P, PP vs M  | Peak RSS: M2, MP, P, PP vs M (M median) |
| ---------------------- | -------------------------- | --------------------------------------- |
| `/`                    | 0.967, 0.795, 0.729, 0.663 | 0.997, 1.295, 1.536, 1.399 (2.1 GiB)    |
| `/docs/authentication` | 0.979, 0.795, 0.726, 0.691 | 0.995, 1.156, 1.352, 1.275 (1.7 GiB)    |

Transforms are the same on every side: rsc 3,975-3,977, ssr 4,083 (`/`) or 629 (`/docs/authentication`).
`fetchModule` calls, typical per sample:

| Page                   | M, M2                | MP                   | P                              | PP                             |
| ---------------------- | -------------------- | -------------------- | ------------------------------ | ------------------------------ |
| `/`                    | ssr ~12,240, rsc 151 | ssr ~12,155, rsc 151 | ssr 11,726-11,830, rsc 148-149 | ssr 11,801-11,884, rsc 146-147 |
| `/docs/authentication` | ssr ~1,914, rsc ~167 | ssr ~1,892, rsc ~166 | ssr 1,572-1,604, rsc 162-166   | ssr 1,576-1,589, rsc 163-166   |

### PP stalls on `/`

PP's first `/` request took 89-148 s in rounds 1-5 (165 s in warm-up), against 25-27 s for P and 26-29 s for MP;
vinext logs it as render time (`GET / 200 in 133.9s (compile: 384ms, render: 133.4s)`). A diagnostic PP sample
(`diag-PP/` in `logs.tgz`, `cpu-sample.sh`: CPU of the vite and workerd processes every 2 s) took 99.9 s. Both processes
were busy until ~45 s after launch, then mostly idle (0-7% CPU) until ~124 s, with one burst at ~69 s. So the extra
time is waiting, not work. No timeout or error is logged, and the response is the usual 200 with the same size. On
`/docs/authentication`, PP is not affected (0.807). Cause not investigated: it needs both the runner prefetch and
server pre-transform, and only shows on the page with the large ssr graph.

### Comparison with the earlier pre-transform run

The earlier run (`../../framework-pretransform/saas/`, the app's own Vite 8.3.8 and the plugin's own runner) measured
pre-transform on/off at 0.715 on `/`. Here MP/M is 0.826 on Vite 8.4.1 with the re-bundled runner and separate caches.
Results from the two runs are not directly comparable.

## Error lines

Only the app's local-D1 errors, the same on every side and also present in the earlier run: `[vinext] Server render
error: DrizzleQueryError ... D1_ERROR: no such table: cms_entry` (one per `/` sample; one extra in PP round 4's warm
request) and `no such table: cms_navigation_item` / `cms_entry` (two per `/docs/authentication` sample). Pages still
return 200. No "Pre-transform error" lines, no re-optimization in measured samples.

## Files

`build.sh`, `link.sh`, `rounds.sh` (`rounds.sh <out> 0 5 5199 / /docs/authentication`), `run-one.mjs` and
`bench.vite.config.ts.tmpl` (the pre-transform harness, plus MP/PP pre-transform, per-side cacheDir and per-sample
verification), `summ.mjs`, `cpu-sample.sh`. `logs.tgz`: the run's logs, the aborted shared-cache run, the PP
diagnostic, and the one-sample re-bundle trials.
