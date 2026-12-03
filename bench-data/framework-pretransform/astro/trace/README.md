# Astro startup trace

`run-one.mjs` and `bench.vite.config.ts.tmpl` are the harness from `../..` with one addition: each transform records its end time, and the result reports how many transforms per environment finished before the "ready" line. `traces.tgz` holds the per-sample traces as `[epoch ms, environment, id]`, plus `startAt` and `readyAt`.

Run: withastro/docs 42e4d7f, `BENCH_KIND=astro`, `/en/getting-started/`, rounds 1–3, off/on. Round 1's off side became ready in 24 s, an outlier.
