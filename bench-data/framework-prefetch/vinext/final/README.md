# Final squash: wip/module-runner-prefetch-final at 435ab59

435ab59 squashes three changes: the prefetch with the 64-at-once cap (de78182), the stale-read fix, and a
pre-transform skip. With the skip, the runner sends `prefetch: true` with `fetchModule`, and the environment then
stops pre-transforming (`environment._runnerPrefetches` → `_preTransformRequests` false).

Setup as in `../README.md`: the vinext template c2d247d, `CLOUDFLARE_VITE_FORCE_LOCAL=true`, a fresh dev server
per sample and a dependency-optimizer cache per side. Each build's workerd runner is re-bundled and swapped in:

- M (main 7ef42b1): md5 `61457ffef58924c11150b0c361dd04fe`;
- 435ab59: built with `build.sh`, re-bundled with
  `rolldown dist/node/module-runner.js --format esm --platform neutral`, md5 `5afde2579661be283a02e6416da16275`.

Sides, rotated, on `/`; warm-up round 0 discarded, rounds 1-5 kept:

- M: main, default config.
- N: 435ab59, default config.
- NE: 435ab59 with `environments.{ssr,rsc}.dev.preTransformRequests: true`, set explicitly by the wrapper config
  (`BENCH_ENV_PT=1`). These are the two environments that run in workerd.

All sides ran with the plugin's `invoke` timing patch (`../investigation/runner-worker-invoke-timing.patch`).
The patch logs failed attempts and calls over 3 s, so that "Network connection lost" retries, which the plugin
otherwise retries silently, are counted (`invoke_errors`, `invoke_slow`, `connection_lost`). The plugin file was
restored afterwards (`run-final.sh`).

| Side | Cold `/` median (min-max) | vs M, per round     | Ready vs M | Node peak RSS, MiB  | workerd peak RSS, MiB |
| ---- | ------------------------- | ------------------- | ---------- | ------------------- | --------------------- |
| M    | 34.3 s (31.9-35.8)        | 1                   | 1 (43.9 s) | 1,193 (1,181-1,211) | 896 (877-901)         |
| N    | 23.2 s (22.3-26.0)        | 0.701 (0.624-0.758) | 0.673      | 1,509 (1,467-1,570) | 922 (889-967)         |
| NE   | 23.2 s (22.7-24.2)        | 0.690 (0.649-0.711) | 0.665      | 1,552 (1,517-1,574) | 931 (906-960)         |

- NE/N cold is 1.010 (0.930-1.040).
- Total peak RSS vs M: N 1.169 (1.131-1.218), NE 1.185 (1.167-1.231).
- All 18 samples returned 200. Sizes per side are within 300 bytes (271.25-271.56 KB).
- "Network connection lost": 0 in every sample. Failed invoke attempts: 0. Invokes slower than 3 s: 0. No
  dependency re-optimization in any sample.
- Transforms are the same on every side (rsc 3,975-3,976, ssr 4,083). ssr `fetchModule` calls: M 12,228-12,246;
  N 11,971-11,997; NE 11,967-11,981.
- The skip works as intended. In NE, `config.dev.preTransformRequests` is true for rsc and ssr, but
  `_runnerPrefetches` becomes true and the effective `_preTransformRequests` is false. N reports the same
  effective state (`effectivePre`, `runnerPrefetches` in each row). `client` keeps pre-transform.

No A/A side in this run. The main run's A/A spread on `/` was 0.94-1.05.
