# Why Rolldown's module runner (N) has no gain on nuxt `unit`

Measured 2026-12-10 in a new cloud container (4 vCPU, Node v24.22.3 unless stated). This container is faster
than the one behind `README.md`: classic loads in about 155 ms per file here, against 223 ms there. Numbers
compare only within one experiment. The builds are the same as in `README.md`: Vitest #12149 `4e8041b`, Vite M
(`b0fee68` + the ssr-chunk-cache diff) and Rolldown `1f268ae3` (release binding). The timed set is the 306 files
in `timed-files.txt`, run with `--maxWorkers=4 --no-fsModuleCache`.

## Answer

Module loading is a small part of nuxt `unit`, and N's loading work on nuxt is mostly cost it shares with
classic.

- **Loading share:** Vitest's own summary gives `tests 83%, import 9%, transform 5%, setup 2%`. That is from
  `profile/logs.tar.gz`, C run.
- **Externals:** in a typical nuxt test file, N's import time (151 ms) breaks down as follows:
  - 66 ms (44%) goes to about 26 native externals from `node_modules`. Classic loads the same externals: 26 per
    file, 55 ms self time.
  - 40 ms goes to the server's `compileEntry`.
  - 15 ms is RPC overhead.
  - 8 ms is the payload script.
  - 20 ms is module evaluation and everything else.
  - About 2 ms is mock preparation.
- **Where N gains:** N saves time when a file has many bundled modules, because one payload replaces one fetch
  per module. nuxt's files bundle 47 modules on average (median 29). svelte.dev's bundle 122 (median 238).
- **Fixed cost per file:** on small graphs, the server's compile has a cost per test file of roughly 25 ms. Nearly
  half the nuxt files (136 of 304) have fewer than 20 bundled modules.
- **Narrower gap:** classic got faster between the two benchmarks. The single-variable runs below attribute that
  to the Vitest 5.2 beta and Node 24. Node's compile cache, which Vitest 5.2 turns on, speeds up both sides
  equally.

## 1. Where N's load time goes

`profile/`: two runs of N with `RMR_PROFILE` (`scripts/vitest-rolldown-runner.js` `rolldownProfiled`,
`scripts/patch-vitest-profile.mjs`) and one of svelte.dev's 8 timed files. Per test file, means, summarized with
`scripts/prof-summ.mjs`. N runs 304 nuxt files through the runner; the other 2 use another environment.

| Per test file                                        | nuxt run 1      | nuxt run 2 | svelte.dev       |
| ---------------------------------------------------- | --------------- | ---------- | ---------------- |
| Runner import, setup file + test file (ms)           | 151.9           | 150.0      | 343.0            |
| Payload RPC (ms)                                     | 55.0            | 55.2       | 153.0            |
| of which server `compileEntry` (ms)                  | 40.3            | 39.6       | 135.1            |
| of which transport and serialization (ms)            | 14.7            | 15.6       | 17.8             |
| Payload evaluation, externals included (ms)          | 75.1            | 73.9       | 178.7            |
| of which native externals (`runExternalModule`) (ms) | 66.5            | 65.5       | 164.4            |
| of which payload script (ms)                         | 8.6             | 8.4        | 14.3             |
| Mock preparation (`beforeRun`) (ms)                  | 1.6             | 1.6        | 1.2              |
| Module evaluation and rest (ms)                      | 20.2            | 19.3       | 10.1             |
| Bundled modules, mean (median)                       | 47.4 (29)       | 47.4 (29)  | 121.8 (238)      |
| Externals, mean (median)                             | 26.4 (25)       | 26.4 (25)  | 18.6 (15)        |
| Payload size, mean (median)                          | 478 KB (189 KB) | same       | 952 KB (1.84 MB) |
| Vitest load, setup + collect (ms)                    | 156.8           | 155.6      | –                |

The split is approximate in one place. An external loaded later, by `import()` from module code, falls outside
"payload evaluation" and lands in "rest".

For comparison, classic on the same nuxt files was measured with `--experimental.importDurations.limit=100000` and
`scripts/imports.mjs` (`profile/C-imports.json`). It loads 46.3 transformed modules per file (median 29), with
76 ms of self time. It also loads 25.8 externals (median 23), with 55 ms of self time. Its fetch wait is 49 ms and
its load 158 ms per file. Both sides load the same graph. The externals cost both about the same, and the bundled
part is small.

The server's compile cost per test file, by graph size (nuxt run 1):

| Bundled modules | Files | Server ms/file | ms per module |
| --------------- | ----- | -------------- | ------------- |
| < 20            | 136   | 25.0           | 4.20          |
| 20–39           | 27    | 65.0           | 2.35          |
| 40–79           | 83    | 36.0           | 0.56          |
| ≥ 80            | 58    | 71.1           | 0.55          |

On large graphs the server costs about 0.55 ms per module. On small graphs a fixed cost of roughly 20–25 ms per
entry dominates; this covers client registration and the per-entry work of `compileEntry`. Classic has no such
fixed cost: it fetches each module from Vite's transform cache.

## 2. Repeated work

- **Per file, every payload:** nuxt `unit` runs with `isolate: true` (forks), so each test file gets a new worker.
  N creates one runner, with a new client id, per test file. Every file is therefore compiled and sent its whole
  bundled graph: 478 KB on average, source maps included. The server's cost repeats for every file
  (`compileEntry` 40 ms/file), whatever the other workers already received.
- **Untested: transform cache across clients.** I didn't check whether the engine reuses module transforms across
  clients and repeats only the per-client generation. The cost per module (0.55 ms on large graphs) suggests
  generation, not transform.
- **Mocks and resets are not a cost:** `beforeRun` takes 1.6 ms per file. There are 2.4 payloads per file (setup
  file, test file, dynamic imports); `vi.resetModules` doesn't cause repeated payloads.
- **Classic repeats work too:** it re-evaluates every module per file. Vitest's isolation hint estimates
  `isolate: false` would save about 14.6 s of 82 s.

## 3. Caching

- **fs module cache:** every run here and in `README.md` uses `--no-fsModuleCache`, so classic doesn't reuse
  transforms from disk across runs.
- **Node's compile cache:** #12149's Vitest (5.2) turns it on for forks workers on Linux; Vitest 5.1.2 does not.
  It is `NODE_COMPILE_CACHE` in the project tmp dir, which persists across runs (`src/node/pool.ts`). It covers
  modules Node loads itself: Vitest, and externals on both sides. It doesn't cover the code either runner
  evaluates with `vm`.
- **It helps both sides equally.** `exp2-compile-cache/`, 3 interleaved reps, setting
  `NODE_DISABLE_COMPILE_CACHE=1` turns it off:

| Variant              | Load ms/file per rep | Mean | Fetch wait mean |
| -------------------- | -------------------- | ---- | --------------- |
| C, compile cache on  | 166, 160, 174        | 167  | 51              |
| C, compile cache off | 180, 176, 187        | 181  | 49              |
| N, compile cache on  | 153, 153, 148        | 152  | 56              |
| N, compile cache off | 172, 164, 161        | 166  | 52              |

## 4. Why classic caught up

`exp1-node-vitest/`, 3 interleaved reps each, compile cache at its default:

| Variant                        | Load ms/file per rep | Mean |
| ------------------------------ | -------------------- | ---- |
| C, Vitest 5.1.2 (npm), Node 24 | 186, 180, 183        | 183  |
| C, #12149 Vitest, Node 24      | 154, 151, 155        | 153  |
| C, #12149 Vitest, Node 22      | 169, 170, 165        | 168  |
| N, #12149 Vitest, Node 24      | 147, 144, 158        | 150  |
| N, #12149 Vitest, Node 22      | 153, 157, 149        | 153  |

- **Vitest 5.1.2 → 5.2 beta:** classic gains 30 ms per file, nearly all of it in its import phase (134 → 107 ms).
  - The compile cache explains about 14 ms of that (section 3), and it helps N as much.
  - The other ~16 ms is not attributed. The diff from v5.1.2 to the #12149 head touches 58 runtime files.
- **Node 22 → 24:** classic gains 15 ms per file and N 3. N's gap over classic shrinks from 15 to 3 ms.
- **Not tested: N on Vitest 5.1.2.** The earlier result (N −13%, 281 → 243 ms on these 306 files) also used an
  older Rolldown (`cabdc773` + patches) and runner. That old-to-new comparison is not single-variable.
- **Not the cause: the file set.** On the same 306 files, the earlier data gives C 281 and N 243 ms, as on all its
  323 files.
- **Node 22 failures:** 2 files fail on both sides because `URLPattern` is missing on Node 22. They are included
  in these means.

## Fix options (not implemented, estimates unverified)

- **Lower the server's fixed cost per entry (Rolldown).** Make `registerClient` + `compileEntry` cheap for a small
  graph, or reuse a client's generated chunk for a graph another client has already received.
  - Gain: up to ~20–35 ms of the 40 ms per file, about 15–20% of load, but only about 2–3% of wall time on nuxt.
  - Size: a moderate engine change, a few hundred lines. This guess comes without reading the engine code.
- **Send source maps lazily (integration).** The payload's map would be fetched only when a stack trace needs it.
  - Gain: part of the 15 ms transport cost, since payloads average 478 KB.
  - Size: about 50 lines in the runner and RPC.
- **Bundle `node_modules` dependencies instead of loading them natively.** This targets the largest part, 66 ms
  per file. Classic pays the same cost, so this is the only way for N to pull ahead on nuxt.
  - Risk: it changes CommonJS interop and mocking of packages. It is a design change, not a fix.

Wall time is dominated by test bodies (83–85%). No runner change can move nuxt's wall time by more than the 9–15%
that loading takes.
