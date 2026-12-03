# Astro (withastro/docs): module runner prefetch vs SSR pre-transform

Tested 2026-12-03 in a 4 vCPU cloud container with nothing else running during measurement.

|             |                                                                                                       |
| ----------- | ----------------------------------------------------------------------------------------------------- |
| App         | withastro/docs 42e4d7f, Astro 7.4.2 (server code in process), pnpm 11.28.8 `--frozen-lockfile`        |
| Node        | 24.22.3 (the app's `.node-version`)                                                                   |
| Pinned Vite | 8.3.5. Every sample instead ran a linked build of 8.4.1 (below)                                       |
| Pages       | `/en/getting-started/`, `/en/reference/configuration-reference/`                                      |
| Rounds      | 0 (warm-up, discarded), then 1-5. Sides rotated per round, fresh `astro dev --ignore-lock` per sample |

Builds (Dunqing/vite):

- `M`, `M2`: two separate worktrees and builds of 7ef42b1 (vitejs/vite main). M2 is the A/A control.
- `P`: 7dff772 (`wip/module-runner-prefetch-issue-order`, P1). That is main plus b8094e0, where the module runner fetches a module's static imports ahead of evaluation, plus 7dff772, which uses another import's fetched-ahead results only if they were fetched after it started.
- `MP` / `PP`: M / P with `server.preTransformRequests: true`, set through the wrapper config with `BENCH_PT=1`.

Each build is `pnpm install --frozen-lockfile` followed by `rolldown --config rolldown.config.ts` in `packages/vite`. P1's `dist/node/module-runner.js` contains `prefetchImports`; main's does not.

## Harness (`harness/`)

The harness is `../../framework-pretransform/` with these changes:

- **5 sides:** `rounds.sh` runs M, M2, MP, P and PP, and `summ5.mjs` computes ratios against M per round, with M2/M as the A/A control.
- **Explicit pre-transform setting:** `run-one.mjs` takes `BENCH_PT` from the environment.
- **Per-sample build check:** the bench plugin reports the realpath of the `vite` that `astro` resolves, whether its `module-runner.js` has `prefetchImports`, and the `cacheDir`. `summ5.mjs` excludes a sample if any of these doesn't match its side, or if `preTransformRequests` for `ssr` doesn't match. None was excluded.
- **Linking:** `link.sh` symlinks `node_modules/.pnpm/vite@*/node_modules/vite` to the side's build and checks what resolves, like `svelte.dev-pretransform/link.sh`. Originals were restored at the end.
- **Stray servers:** `rounds.sh` checks for leftover `astro dev` processes before each sample. None were found.

Workarounds:

1. **Builds live under a `node_modules` path** (`/home/user/fp/node_modules/vite-*`). When a build is linked from outside a `node_modules` path, Vite does not externalize it. Astro's SSR then transforms Vite's own `dist/node/chunks/node.js`, and the first request times out after 300 s.
2. **One dep-optimizer cache per side** (`vite.cacheDir = node_modules/.vite-bench-<side>`). The first run shared a single cache, so switching builds between samples logged "Re-optimizing dependencies because vite config has changed" in 10 of 28 samples, measured rounds included. That run was stopped. It is kept as `results-shared-cache.jsonl` and is not used for any conclusion. The kept run has no re-optimization lines.

## Results (`results.jsonl`, `summary.txt`)

Cold is the first response time. Ratios are per-round X/M: median (min-max), over 5 rounds. "Beyond A/A" counts the rounds where 1 - X/M > |M2/M - 1|.

| Page                    | M cold ms | MP/M                     | P/M                      | PP/M                     | M2/M                | PP/MP               |
| ----------------------- | --------- | ------------------------ | ------------------------ | ------------------------ | ------------------- | ------------------- |
| getting-started         | 7044      | 0.827 (0.767-0.829), 5/5 | 0.812 (0.783-0.814), 5/5 | 0.809 (0.768-0.859), 5/5 | 0.993 (0.975-1.008) | 0.982 (0.934-1.055) |
| configuration-reference | 7522      | 0.816 (0.797-0.845), 5/5 | 0.838 (0.778-0.867), 5/5 | 0.835 (0.788-0.858), 5/5 | 0.999 (0.989-1.011) | 1.038 (0.953-1.058) |

Ready time and peak RSS vs M (medians; getting-started / configuration-reference):

| Ratio | Ready         | Peak RSS      |
| ----- | ------------- | ------------- |
| M2/M  | 0.995 / 0.970 | 1.009 / 1.002 |
| MP/M  | 1.064 / 1.062 | 1.032 / 0.983 |
| P/M   | 1.029 / 0.985 | 1.011 / 0.951 |
| PP/M  | 1.042 / 1.050 | 1.023 / 0.962 |

Transforms are the same on every side: astro 138 on both pages, ssr 716 on getting-started and 709 on configuration-reference.

fetchModule calls, in the form astro / ssr:

| Side  | getting-started     | configuration-reference |
| ----- | ------------------- | ----------------------- |
| M, M2 | 331 / 1971          | 331 / 1947              |
| MP    | 331 / 1965-1967     | 331 / 1942-1943         |
| P     | 266-268 / 1792-1801 | 262-270 / 1771-1782     |
| PP    | 260-266 / 1787-1795 | 260-266 / 1766-1771     |

The calls confirm that Astro's server code goes through Vite's module runner in both the `ssr` and `astro` environments.

Every response was HTTP 200 in all 60 samples, and no log has an error or "Pre-transform error" line. Cold response sizes take 2 values on one page and 3 on the other, and the same values appear on every side, M and M2 included. The bodies were not saved, so the difference was not diffed.

## Reading

- **Prefetch alone (P):** it gives the same cold gain on this app as pre-transform alone (MP), about 0.81-0.84x. Both are beyond the A/A spread in 5 of 5 rounds on both pages.
- **Both together (PP):** no further gain over either alone. PP/MP is 0.98 and 1.04, inside the noise.
- **Startup cost:** P costs less ready time than MP, at 0.99-1.03 vs about 1.06. Pre-transform starts work at startup; the prefetch only starts work once a request arrives.
- **fetchModule calls:** P makes about 9% fewer calls than M in `ssr` and about 20% fewer in `astro`, with the same transforms.
