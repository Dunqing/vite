# Module fetch waterfall: svelte.dev, first page

sveltejs/svelte.dev 7fb7bc77 (`apps/svelte.dev`), SvelteKit dev SSR with the runner in the Vite process. Node 24.23.0. Builds: main 7ef42b1 and prefetch 7dff772, linked with `../svelte.dev-pretransform/link.sh` (as `bench/harness/link.sh`).

- `trace.config.ts` wraps the app's `vite.config.ts`. It records every SSR `fetchModule` call (start, end, full/cache/externalized), every module evaluation by the runner, and each page request's start and finish, and serves them at `/__trace`.
- `rec.mjs <side> <page> <out>` runs one fresh dev server (dependency cache kept), makes the cold request, and dumps the trace. Vite 8.4 needs `--bypass-lock` after a killed run.
- `rounds.sh` runs 3 rounds, M and P alternating, on `/`.
  - Cold times (client side): M 4823 / 3768 / 4578 ms; P 3903 / 3021 / 2749 ms.
  - All 200; 1,614 modules evaluated on every run; fetchModule calls M 2,037, P 1,982–1,987.
- `chart.mjs runs/M-3.json runs/P-2.json > waterfall.svg` draws the median run of each side.
  - Rows: full fetches, by request time, from the runner's request to the response.
  - Strip: fetches in flight in 10 ms bins (peak M 25, P 1,362), with a separate scale per panel.
  - Colors come from CSS classes (`wf-*`) that the page defines.

## Three sides: main, pre-transform, prefetch (`runs3/`, `waterfall3.svg`)

`rounds3.sh` adds MP: the main build with `environments.ssr.dev.preTransformRequests: true` (`BENCH_PT=1`). Each trace records the effective value as `pre`. 3 rounds, sides rotated.

- Cold times (client side): M 3986 / 4718 / 4528 ms; MP 3081 / 3386 / 2844 ms; P 2429 / 2731 / 2727 ms.
- All 200; 1,614 modules evaluated on every run.
- Medians drawn: M-3, MP-1, P-2. `node chart.mjs "<label>" <trace> <class> ...` takes one triple per panel.
- In-flight peaks: M 37, MP 153, P 1,362.

With pre-transform, fetches return in ~0.1 ms (p50) because the server transformed the module before the request. The transforms themselves aren't in the trace.

The step at ~1.3 s is `src/lib/server/content.ts`: an eager glob that statically imports ~1,250 content files as `?url`. P requests them all within 10 ms of receiving it.

## Phase bars and modules-evaluated chart (`chart2.mjs`)

`node chart2.mjs` reads the `runs3/` medians (M-3, MP-1, P-2) and writes `phases.svg` and `cumulative.svg`, the two charts on the benchmark page.

Phases, measured from the page request:

1. startup, until `content.ts`'s code arrives;
2. the 1,244 `/content/` modules, until the last one finishes evaluating;
3. other modules;
4. the first gap of more than 100 ms with no fetch in flight;
5. the rest, until the response.

| Side | Startup | Content imports | Other | Gap | Rest | Response |
| ---- | ------- | --------------- | ----- | --- | ---- | -------- |
| M    | 1398    | 1460            | 192   | 458 | 968  | 4475 ms  |
| MP   | 1322    | 433             | 53    | 496 | 683  | 2988 ms  |
| P    | 1212    | 454             | 39    | 354 | 608  | 2666 ms  |
