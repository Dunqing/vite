# tanstack.com: final prefetch commit (435ab59)

A confirmation run with the same app, pages, machine and harness as `../README.md`: TanStack/tanstack.com 668a8e5,
`/` and `/blog`, Node 24.22.3. It ran later the same day (2026-12-03), so compare only ratios within this run.

## Sides

| Side | Build                                                   | Config                                                                               |
| ---- | ------------------------------------------------------- | ------------------------------------------------------------------------------------ |
| M    | vitejs/vite main 7ef42b1 (the same build as `../`)      | default                                                                              |
| M2   | 7ef42b1, the second worktree and build (A/A control)    | default                                                                              |
| F    | Dunqing/vite `wip/module-runner-prefetch-final` 435ab59 | default                                                                              |
| FP   | F's build                                               | `environments.ssr.dev.preTransformRequests: true`, set explicitly (`BENCH_PT_SSR=1`) |

435ab59 is 7ef42b1 plus one commit. The runner fetches static imports ahead of evaluation, at most 64 at a time,
and sends `prefetch: true` with `fetchModule`. Once an environment receives that flag, it stops pre-transforming
for `dev.preTransformRequests`. It was built like the other builds: `pnpm install --frozen-lockfile`, then
`../../node_modules/.bin/rolldown --config rolldown.config.ts`. Version 8.4.1.

The workerd runner was swapped as in `../README.md`. The command:

```
../../node_modules/.bin/rolldown dist/node/module-runner.js --format esm --platform neutral --file runner-F.workerd.js
```

It used rolldown 1.3.4, whose `experimental/runtime` is identical to M's. The F bundle's md5 is
5afde2579661be283a02e6416da16275 (`prefetchImports` present). M and M2 use the same bundle as before,
61457ffef58924c11150b0c361dd04fe, byte-identical. All 48 samples were checked:

- the side's Vite build was loaded;
- the side's runner bundle was in place before and after the sample;
- every request returned 200 with the same size (`/` 252,461, `/blog` 272,331).

At the end, the original Vite package and runner file were restored.

Each side has its own dep-optimizer cache (`node_modules/.vite-bench-<side>`). No log contains "Re-optimizing".
There are no error lines and no "Pre-transform error" lines.

The wrapper's `/__bench` now also reports `runnerPrefetches` per environment (`environment._runnerPrefetches`):

- **F and FP:** true for `ssr` and the auxiliary workers (`recovery`, `og`, `starter`, `chat`), false for `client`. So
  the flag reaches the server through `@cloudflare/vite-plugin`'s transport.
- **M and M2:** false everywhere.
- **`pre.ssr`:** true only on FP.

## Results (rounds 1-5; round 0 discarded; full output in `summary.txt`)

Cold first response, ratio vs M (median, min-max), and rounds faster than M beyond |M2/M − 1|:

| Page    | M median | M2/M                | F/M                      | FP/M                     | FP/F                |
| ------- | -------- | ------------------- | ------------------------ | ------------------------ | ------------------- |
| `/`     | 23.2 s   | 1.101 (0.982-1.105) | 0.811 (0.751-0.874), 5/5 | 0.813 (0.760-0.896), 5/5 | 1.019 (0.869-1.194) |
| `/blog` | 23.7 s   | 1.030 (0.931-1.054) | 0.790 (0.698-0.841), 5/5 | 0.788 (0.763-0.896), 5/5 | 1.093 (0.937-1.103) |

Side medians, min-max:

| Page    | M                  | M2                 | F                  | FP                 |
| ------- | ------------------ | ------------------ | ------------------ | ------------------ |
| `/`     | 23.2 s (22.3-23.6) | 25.6 s (22.6-25.8) | 18.7 s (17.1-20.3) | 18.5 s (17.6-20.9) |
| `/blog` | 23.7 s (23.3-23.9) | 24.0 s (22.1-25.2) | 18.9 s (16.5-19.6) | 18.6 s (18.1-21.2) |

- **Ready vs M:** F 0.948 / 0.947, FP 0.942 / 0.922. A/A 1.068 / 1.008.
- **Peak RSS vs M** (M is about 3.0 GiB): F 1.004 / 1.025, FP 1.014 / 1.041. A/A 0.989 / 1.006. In `../`, P1 (no cap,
  no skip) was 1.081 / 1.076.
- **`fetchModule` calls (`ssr`):** `/` M ~7,391, F and FP 7,046-7,055. `/blog` M ~7,196, F and FP 6,853-6,866.
  P1 in `../` spread more widely (`/` 7,003-7,083).
- **Transforms** are identical on all four sides: `ssr` 2,608 / 2,555, `chat` 128, `starter` 52, `og` 30, `recovery` 4.
  Setting pre-transform explicitly on FP adds no transform, so the skip works. PP's one missing transform in `../`
  does not occur here.

## Files

- `results.jsonl`: rounds 0-5, 48 rows.
- `summary.txt`: `BENCH_SIDES="M M2 F FP" node summ5.mjs results.jsonl`.
- `logs.tgz`: the dev server logs.
- The harness:
  - Run as `BENCH_SIDES="M M2 F FP" rounds.sh out-final 0 5 5199 / /blog`.
  - It is a superset of `../`'s: sides F and FP, `BENCH_PT_SSR`, `runnerPrefetches`, and side lists from `BENCH_SIDES`.
  - With the default side list it gives the same output as `../`'s.
