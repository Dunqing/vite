# Vitest: server-side pre-transform (`dev.preTransformRequests`) and module runner prefetch

Measured 2026-12-02 in one session: cloud container, 4 vCPU Intel Xeon @ 2.30GHz, 15 GB RAM, Node v22.23.5.
`vitest run --project unit --maxWorkers=4`, a separate `--fsModuleCachePath` per side and suite.

## Setup

- Suites
  - vueuse/vueuse 6680e578, Vitest 5.1.0, `unit` project (jsdom, Vite environment `client`), 132 files.
  - nuxt/nuxt 5616c735, Vitest 5.1.2, `unit` project (node, Vite environment `ssr`), 327 files. Picked for mocking:
    79 test files call `vi.mock` 120 times, every call with a factory, plus 4 `vi.doMock` (no `__mocks__` dirs). The
    mocked ids include virtual modules such as `#internal/nuxt/nitro-config.mjs`. It installs with
    `pnpm install --frozen-lockfile` and runs here. lobehub/lobe-chat (Vitest 5.1.2, ~13k `vi.mock` calls) was the
    first choice, but it has no committed lockfile, and the session's permission check blocked an unlocked install.
    The nuxt unit globalSetup runs `pnpm nuxt prepare` on all 58 fixtures in parallel, which ran out of memory here,
    so the fixtures were prepared once beforehand, one at a time (`nuxt prepare` in each). The globalSetup then skips them.
    9 tests in 2 files fail on every run and side: `URLPattern` needs Node 24 (url-pattern.test.ts), plus 1 test in
    nitro-config.test.ts.
- Sides (interleaved, order rotated each round; scripts/rounds.sh, scripts/ph.sh)
  - A: Vite main 7ef42b1 (/home/user/vite-a), stock Vitest: pre-transform forced off.
  - A2: a second clone and build of 7ef42b1 (dist byte-identical to A): A/A control.
  - P: A's build; Vitest dist patched by scripts/patch-vitest-pretransform.mjs (drops the two forced `= false`
    assignments) and `BENCH_PT=1`, which makes scripts/bench-plugin.mjs return `server.preTransformRequests: true` and
    `environments.{client,ssr}.dev.preTransformRequests: true` from the suite config.
  - B: feat/module-runner-prefetch e06f75a (/home/user/vite) + scripts/patch-vitest-static-imports.mjs.
  - BP: B plus P's change.
- Builds: `pnpm install --frozen-lockfile`, then `rolldown --config rolldown.config.ts` in packages/vite.
  Every Vite 8.x dir of the suite's pnpm store (2 for vueuse, 1 for nuxt) is replaced by a symlink to the side's build.
- Checked before every run (ph.sh exits on a mismatch; 0 failures in all 140 measured and warm-up runs):
  - the resolved Vite dir and its commit;
  - `prefetchImports` in its module-runner dist (B/BP only);
  - the 3 `staticImports` passthrough lines in Vitest's dist (B/BP only);
  - the 2 pre-transform patch markers (P/BP only).
    After each run, `stats.servers` records the resolved `server.preTransformRequests` and each environment's
    `dev.preTransformRequests`, as logged by bench-plugin's `configureServer`. They are true for P/BP and false
    for A/A2/B in every run (column "pre-transform").
- bench-plugin.mjs is added to both suites' configs on every side (suite-diffs/). It counts transform hook calls per
  environment ("transforms") and distinct ids. "Pre-transform error lines" is `grep -c 'Pre-transform error'` on the run log.
- Phases come from scripts/phase.mjs (as in bench-data/vitest-vueuse), summed over files and divided by the file count:
  - fetch wait = setup + collect fetch durations;
  - import = collect minus its fetch;
  - load = setup + collect.
- Two cache states, because Vitest's `fsModuleCache` (on by default) decides whether the server transforms at all:
  - warm (runs/vueuse, runs/nuxt): the default. The side's own cache dir is filled by earlier runs. vueuse: warm-up
    plus 6 rounds; nuxt: warm-up plus 5 rounds.
  - cold (runs/*-cold): `--no-fsModuleCache`, so every run transforms the whole graph, as on a first run or in CI
    without a cache. Warm-up plus 5 rounds each.

## Answers

1. Pre-transform (P vs A) is never faster here.
   - Cold cache: P is slower in both suites. nuxt +6.1 s wall (+5.8%), positive in 5 of 5 rounds and above the A/A
     spread in 4 of 5. vueuse +1.25 s (+3.8%), positive in 4 of 5 and above the A/A spread in 4 of 5.
   - In both cold suites, load per file rises in every round: by 30-35 ms on average (18-49 per round; A/A within ±18),
     almost all of it fetch wait.
     The runner's fetches queue behind transforms of modules it may not need.
   - Warm cache, vueuse: no effect. Every module comes from Vitest's fs cache, the server transforms 0 modules, so
     nothing triggers pre-transform.
   - Warm cache, nuxt: about 114 modules per run still go through the server. Pre-transform then transforms another
     ~345 modules per run that the fs cache would have served (459 vs 114). Load per file is +23 ms in 5 of 5 rounds
     (A/A up to +18); wall time (+1.9 s mean, mixed sign) is not a real difference.
   - P transforms more modules than A in every case: vueuse cold 799 vs 507 (+58%); nuxt cold 2093 vs 1260 (+66%);
     nuxt warm 459 vs 114.
   - P logs `Pre-transform error` lines that A never does: vueuse 40 per cold run; nuxt 19-21 per cold run and 0-2 per
     warm run. A logs none.
     - vueuse: Node builtins (`node:http`, `stream`, `util`, ...) imported by msw and axios's node adapter. The jsdom
       runner uses the `client` environment, where these don't resolve as client modules.
     - nuxt: the `vi.mock`ed virtual `#internal/nuxt/nitro-config.mjs` (4 lines), other `#internal/...`, `#build/...`
       and `#nitro/...` virtuals, and Node builtins from consola. This is the vitest-dev/vitest#7345 and #10745 pattern.
   - Test results are the same as A in every run.
2. Prefetch (B vs A, with the Vitest static-imports patch).
   - Import time per file drops by 43-65 ms in every round of every suite and cache state (-46% on nuxt, -62% to -66% on
     vueuse). Fetch wait
     rises by 6-39 ms, so the waiting moves into the prefetch.
   - Net load per file is lower in every round: -22 to -41 ms mean, beyond the A/A spread in all four configurations.
   - Wall time is not established. Warm: vueuse -1.40 s (6 of 6 rounds negative, but individual rounds within the A/A
     range); nuxt -3.79 s (5 of 5 negative, within the A/A range of -3.3 to +5.6). Cold: -1.0 s and -1.2 s, mixed sign.
     jsdom setup (~600 ms/file) and test time (~880 ms/file on nuxt) dominate these suites.
   - Transform counts are unchanged.
   - BP: enabling pre-transform on top of prefetch takes back most of the load gain (nuxt cold -8.8 ms/file vs B's
     -31.9) and adds the same extra transforms and errors as P.

## runs/vueuse

rounds: r1 r2 r3 r4 r5 r6; files per run: 132 passed (132) | 1 failed | 131 passed (132)

| side | vite    | pre-transform (server/all envs) | runs | wall s mean (min-max) | load ms/file | import ms/file | fetch wait ms/file | env ms/file | tests ms/file | transforms | distinct ids | Pre-transform error lines | results                       |
| ---- | ------- | ------------------------------- | ---- | --------------------- | ------------ | -------------- | ------------------ | ----------- | ------------- | ---------- | ------------ | ------------------------- | ----------------------------- |
| A    | 7ef42b1 | false/false                     | 6    | 34.71 (31.85-36.53)   | 229          | 78.0           | 27.2               | 614         | 70            | 0          | 0            | 0                         | 132 passed (132) / 964 passed | 1 skipped | 1 todo (966)           |
| A2   | 7ef42b1 | false/false                     | 6    | 34.49 (32.48-35.98)   | 226          | 75.7           | 24.9               | 613         | 69            | 0          | 0            | 0                         | 132 passed (132) / 964 passed | 1 skipped | 1 todo (966)           |
| P    | 7ef42b1 | true/true                       | 6    | 34.98 (32.91-37.41)   | 229          | 77.6           | 26.4               | 624         | 69            | 0          | 0            | 0                         | 132 passed (132) / 964 passed | 1 skipped | 1 todo (966)           |
| B    | e06f75a | false/false                     | 6    | 33.32 (31.55-34.05)   | 194          | 29.4           | 44.2               | 606         | 71            | 0          | 0            | 0                         | 132 passed (132) / 964 passed | 1 skipped | 1 todo (966)           |
| BP   | e06f75a | true/true                       | 6    | 33.24 (32.12-34.73)   | 191          | 29.3           | 44.4               | 602         | 77            | 0          | 0            | 0                         | 132 passed (132) / 964 passed | 1 skipped | 1 todo (966); 1 failed | 131 passed (132) / 1 failed | 963 passed | 1 skipped | 1 todo (966) |

Paired per-round differences vs A (r1, r2, r3, r4, r5, r6):

| pair | wall s per round                         | mean  | load ms/file per round                   | mean  | import ms/file per round                 | mean  | fetch wait ms/file per round             | mean  | transforms per round   | mean |
| ---- | ---------------------------------------- | ----- | ---------------------------------------- | ----- | ---------------------------------------- | ----- | ---------------------------------------- | ----- | ---------------------- | ---- |
| A2-A | -1.03, -0.57, +0.36, +0.85, -1.59, +0.63 | -0.23 | -9.0, -3.2, -1.2, +3.4, -17.6, +9.6      | -3.0  | -4.4, -2.2, -0.3, -0.7, -6.4, +0.7       | -2.2  | -6.6, -1.4, -1.6, -1.7, -3.9, +1.4       | -2.3  | +0, +0, +0, +0, +0, +0 | +0   |
| P-A  | -0.76, -1.82, +2.63, -0.27, +0.74, +1.05 | +0.26 | -5.3, -14.0, +18.1, -10.0, +8.2, +6.5    | +0.6  | -2.2, -5.2, +7.6, -4.9, +2.9, -0.1       | -0.3  | -3.8, -2.6, +2.2, -1.4, -0.1, +0.5       | -0.9  | +0, +0, +0, +0, +0, +0 | +0   |
| B-A  | -1.12, -1.86, -0.73, -1.76, -2.61, -0.30 | -1.40 | -37.1, -35.5, -33.5, -39.1, -43.0, -21.3 | -34.9 | -47.7, -50.2, -46.0, -52.8, -51.1, -43.4 | -48.5 | +13.0, +18.9, +15.3, +18.7, +17.4, +18.7 | +17.0 | +0, +0, +0, +0, +0, +0 | +0   |
| BP-A | -0.87, -2.05, -1.45, -0.41, -4.41, +0.35 | -1.47 | -33.5, -40.4, -43.9, -31.0, -56.2, -20.8 | -37.6 | -45.8, -51.3, -49.7, -48.9, -53.7, -42.6 | -48.7 | +14.7, +17.3, +15.7, +20.5, +13.4, +21.4 | +17.2 | +0, +0, +0, +0, +0, +0 | +0   |

## runs/nuxt

rounds: r1 r2 r3 r4 r5; files per run: 2 failed | 324 passed | 1 skipped (327)

| side | vite    | pre-transform (server/all envs) | runs | wall s mean (min-max)  | load ms/file | import ms/file | fetch wait ms/file | env ms/file | tests ms/file | transforms    | distinct ids  | Pre-transform error lines | results  |
| ---- | ------- | ------------------------------- | ---- | ---------------------- | ------------ | -------------- | ------------------ | ----------- | ------------- | ------------- | ------------- | ------------------------- | -------- |
| A    | 7ef42b1 | false/false                     | 5    | 102.28 (96.38-108.91)  | 185          | 126.8          | 34.3               | 4           | 883           | 114 (112-116) | 114 (112-116) | 0                         | 2 failed | 324 passed | 1 skipped (327) / 9 failed | 4879 passed | 22 skipped (4910) |
| A2   | 7ef42b1 | false/false                     | 5    | 103.09 (99.21-106.83)  | 191          | 130.5          | 36.3               | 4           | 883           | 113 (112-116) | 113 (112-116) | 0                         | 2 failed | 324 passed | 1 skipped (327) / 9 failed | 4879 passed | 22 skipped (4910) |
| P    | 7ef42b1 | true/true                       | 5    | 104.19 (101.42-107.47) | 208          | 128.5          | 54.5               | 4           | 879           | 459 (457-463) | 459 (457-463) | 0                         | 2 failed | 324 passed | 1 skipped (327) / 9 failed | 4879 passed | 22 skipped (4910) |
| B    | e06f75a | false/false                     | 5    | 98.50 (95.64-103.10)   | 163          | 68.4           | 72.1               | 4           | 850           | 113 (112-118) | 113 (112-118) | 0                         | 2 failed | 324 passed | 1 skipped (327) / 9 failed | 4879 passed | 22 skipped (4910) |
| BP   | e06f75a | true/true                       | 5    | 103.31 (100.44-109.20) | 185          | 72.8           | 88.8               | 5           | 881           | 453 (421-466) | 453 (421-466) | 1 (0-2)                   | 2 failed | 324 passed | 1 skipped (327) / 9 failed | 4879 passed | 22 skipped (4910) |

Paired per-round differences vs A (r1, r2, r3, r4, r5):

| pair | wall s per round                  | mean  | load ms/file per round            | mean  | import ms/file per round          | mean  | fetch wait ms/file per round      | mean  | transforms per round         | mean |
| ---- | --------------------------------- | ----- | --------------------------------- | ----- | --------------------------------- | ----- | --------------------------------- | ----- | ---------------------------- | ---- |
| A2-A | -3.34, -3.28, +2.27, +5.58, +2.84 | +0.81 | -3.1, -2.7, +16.4, +18.2, +2.1    | +6.2  | -2.8, -0.9, +10.2, +12.4, -0.3    | +3.7  | +1.1, -1.3, +4.8, +3.3, +2.3      | +2.0  | +0, +2, -2, -3, +0           | -1   |
| P-A  | -2.25, -2.69, +2.91, +6.38, +5.21 | +1.91 | +14.4, +26.0, +26.5, +27.7, +20.3 | +23.0 | -3.0, -0.4, +3.6, +6.1, +2.3      | +1.7  | +17.8, +25.1, +21.2, +20.7, +16.7 | +20.3 | +347, +348, +343, +342, +345 | +345 |
| B-A  | -6.18, -5.81, -5.01, -1.19, -0.74 | -3.79 | -21.3, -23.7, -23.7, -20.4, -21.8 | -22.2 | -57.5, -60.5, -60.5, -56.6, -56.5 | -58.3 | +38.8, +37.7, +38.4, +37.8, +36.5 | +37.8 | +2, +0, -2, -3, +0           | -1   |
| BP-A | -1.23, +0.28, -4.12, +5.80, +4.40 | +1.03 | -3.0, -4.8, -2.4, +11.1, +1.2     | +0.4  | -55.8, -58.8, -56.2, -45.4, -53.4 | -53.9 | +53.4, +54.0, +54.8, +56.1, +54.5 | +54.6 | +339, +354, +350, +345, +309 | +339 |

## runs/vueuse-cold

rounds: r1 r2 r3 r4 r5; files per run: 132 passed (132)

| side | vite    | pre-transform (server/all envs) | runs | wall s mean (min-max) | load ms/file | import ms/file | fetch wait ms/file | env ms/file | tests ms/file | transforms | distinct ids | Pre-transform error lines | results                       |
| ---- | ------- | ------------------------------- | ---- | --------------------- | ------------ | -------------- | ------------------ | ----------- | ------------- | ---------- | ------------ | ------------------------- | ----------------------------- |
| A    | 7ef42b1 | false/false                     | 5    | 32.64 (31.62-33.47)   | 236          | 72.6           | 50.9               | 553         | 73            | 507        | 507          | 0                         | 132 passed (132) / 964 passed | 1 skipped | 1 todo (966) |
| A2   | 7ef42b1 | false/false                     | 5    | 32.22 (31.32-32.74)   | 230          | 70.4           | 47.5               | 551         | 70            | 507        | 507          | 0                         | 132 passed (132) / 964 passed | 1 skipped | 1 todo (966) |
| P    | 7ef42b1 | true/true                       | 5    | 33.88 (33.37-34.63)   | 266          | 75.0           | 74.5               | 556         | 74            | 799        | 799          | 40                        | 132 passed (132) / 964 passed | 1 skipped | 1 todo (966) |
| B    | e06f75a | false/false                     | 5    | 31.60 (30.48-32.97)   | 195          | 25.0           | 61.2               | 557         | 75            | 507        | 507          | 0                         | 132 passed (132) / 964 passed | 1 skipped | 1 todo (966) |
| BP   | e06f75a | true/true                       | 5    | 32.40 (31.27-34.60)   | 218          | 27.4           | 77.5               | 555         | 71            | 799        | 799          | 40                        | 132 passed (132) / 964 passed | 1 skipped | 1 todo (966) |

Paired per-round differences vs A (r1, r2, r3, r4, r5):

| pair | wall s per round                  | mean  | load ms/file per round            | mean  | import ms/file per round          | mean  | fetch wait ms/file per round      | mean  | transforms per round         | mean |
| ---- | --------------------------------- | ----- | --------------------------------- | ----- | --------------------------------- | ----- | --------------------------------- | ----- | ---------------------------- | ---- |
| A2-A | -0.06, -0.29, -1.08, +0.23, -0.88 | -0.42 | -4.5, -11.9, -6.4, +8.8, -12.1    | -5.2  | -1.7, -3.0, -4.4, +3.5, -5.0      | -2.1  | -2.4, -8.8, +0.7, +1.2, -7.5      | -3.4  | +0, +0, +0, +0, +0           | +0   |
| P-A  | +1.18, +1.87, -0.10, +1.75, +1.53 | +1.25 | +29.9, +34.3, +17.7, +36.3, +34.2 | +30.5 | +1.7, +4.0, -3.7, +5.9, +4.3      | +2.4  | +22.3, +24.6, +25.6, +21.9, +23.4 | +23.6 | +292, +292, +292, +292, +292 | +292 |
| B-A  | -1.00, -0.70, -2.99, +0.47, -0.94 | -1.03 | -39.6, -42.6, -50.9, -27.6, -42.2 | -40.6 | -46.4, -46.7, -51.2, -45.6, -48.1 | -47.6 | +10.1, +6.4, +12.1, +14.7, +8.1   | +10.3 | +0, +0, +0, +0, +0           | +0   |
| BP-A | -1.20, +0.41, -2.02, +0.15, +1.50 | -0.23 | -30.0, -20.5, -28.1, -5.6, -5.6   | -18.0 | -46.5, -44.4, -45.0, -45.3, -44.8 | -45.2 | +18.6, +18.8, +24.7, +40.3, +30.8 | +26.6 | +292, +292, +292, +292, +292 | +292 |

## runs/nuxt-cold

rounds: r1 r2 r3 r4 r5; files per run: 2 failed | 324 passed | 1 skipped (327)

| side | vite    | pre-transform (server/all envs) | runs | wall s mean (min-max)  | load ms/file | import ms/file | fetch wait ms/file | env ms/file | tests ms/file | transforms       | distinct ids     | Pre-transform error lines | results  |
| ---- | ------- | ------------------------------- | ---- | ---------------------- | ------------ | -------------- | ------------------ | ----------- | ------------- | ---------------- | ---------------- | ------------------------- | -------- |
| A    | 7ef42b1 | false/false                     | 5    | 103.80 (99.24-106.17)  | 214          | 128.6          | 61.2               | 5           | 870           | 1260 (1259-1261) | 1260 (1259-1261) | 0                         | 2 failed | 324 passed | 1 skipped (327) / 9 failed | 4879 passed | 22 skipped (4910) |
| A2   | 7ef42b1 | false/false                     | 5    | 104.53 (101.59-106.83) | 211          | 127.0          | 60.7               | 4           | 881           | 1259 (1259-1260) | 1259 (1259-1260) | 0                         | 2 failed | 324 passed | 1 skipped (327) / 9 failed | 4879 passed | 22 skipped (4910) |
| P    | 7ef42b1 | true/true                       | 5    | 109.86 (106.24-114.05) | 249          | 132.2          | 91.1               | 4           | 896           | 2093 (2091-2094) | 2092 (2090-2093) | 20 (19-21)                | 2 failed | 324 passed | 1 skipped (327) / 9 failed | 4879 passed | 22 skipped (4910) |
| B    | e06f75a | false/false                     | 5    | 102.56 (99.95-105.52)  | 182          | 69.0           | 90.4               | 4           | 878           | 1260 (1259-1261) | 1260 (1259-1261) | 0                         | 2 failed | 324 passed | 1 skipped (327) / 9 failed | 4879 passed | 22 skipped (4910) |
| BP   | e06f75a | true/true                       | 5    | 106.41 (102.20-108.52) | 205          | 70.1           | 111.3              | 4           | 892           | 2094 (2092-2096) | 2093 (2091-2095) | 19 (19-21)                | 2 failed | 324 passed | 1 skipped (327) / 9 failed | 4879 passed | 22 skipped (4910) |

Paired per-round differences vs A (r1, r2, r3, r4, r5):

| pair | wall s per round                  | mean  | load ms/file per round            | mean  | import ms/file per round          | mean  | fetch wait ms/file per round      | mean  | transforms per round         | mean |
| ---- | --------------------------------- | ----- | --------------------------------- | ----- | --------------------------------- | ----- | --------------------------------- | ----- | ---------------------------- | ---- |
| A2-A | +0.80, +1.34, -2.49, +2.35, +1.64 | +0.73 | +3.8, -17.7, -4.2, +5.1, -1.9     | -3.0  | +0.0, -9.5, -0.5, +3.9, -1.9      | -1.6  | +3.1, -6.1, -2.3, +1.1, +1.8      | -0.5  | -1, -2, -2, +1, -2           | -1   |
| P-A  | +7.46, +9.24, +1.57, +8.57, +3.47 | +6.06 | +49.1, +36.5, +28.7, +34.9, +26.2 | +35.1 | +8.9, -1.9, +2.3, +6.4, +2.6      | +3.7  | +35.7, +36.4, +26.3, +27.1, +23.8 | +29.9 | +834, +831, +832, +832, +833 | +832 |
| B-A  | -2.58, +0.71, -6.22, +3.10, -1.21 | -1.24 | -28.6, -38.2, -38.0, -30.3, -24.2 | -31.9 | -59.3, -64.8, -62.2, -56.5, -55.1 | -59.6 | +30.5, +28.9, +26.5, +27.9, +32.0 | +29.2 | +1, -1, -1, +0, +0           | -0   |
| BP-A | +0.56, +3.71, +1.65, +2.96, +4.17 | +2.61 | -5.2, -9.8, -5.5, -10.2, -13.0    | -8.8  | -56.3, -61.4, -59.4, -55.9, -59.2 | -58.4 | +51.2, +52.2, +53.4, +46.0, +47.5 | +50.1 | +834, +832, +833, +837, +831 | +833 |

Notes

- vueuse warm BP r3: 1 test failed (useAxios "calling axios with config change" timed out at 5000 ms). It passed in all other
  vueuse runs (warm, cold and trial), so it's treated as a flake; the other runs' results match across sides.
- The cold warm-up (w0) of vueuse-cold A overlapped with a `pnpm install` that this branch's pre-commit hook ran;
  warm-ups are excluded from the tables.
