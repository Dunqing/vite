# svelte.dev: Vitest #12149 (`lazyImports`) vs classic, runner prefetch and Rolldown's module runner

Measured 2026-12-09, about 15:19–15:23 UTC by the container clock, in a Claude Code cloud container: 4 vCPU Intel Xeon
@ 2.10GHz, 15 GB RAM, otherwise idle. Node v24.22.3, pnpm 12.23.0.

## Result

#12149's loader (V) cuts module load per test file from 1008 to 836 ms (−17%) against classic. That is less than the
runner prefetch (P, 671 ms, −33%) and Rolldown's module runner (N, 447 ms, −56%). V is slower than P in load per file in
every round (+102 to +230 ms) and N is faster than V in every round (−313 to −509 ms).

| Side                         | Wall s mean (min–max) | Load ms/file | Import ms/file | Fetch wait ms/file |
| ---------------------------- | --------------------- | ------------ | -------------- | ------------------ |
| C classic                    | 9.52 (8.98–9.77)      | 1008         | 324            | 684                |
| C2 classic (A/A)             | 8.78 (8.35–9.23)      | 1026         | 323            | 703                |
| V #12149 `lazyImports: true` | 8.64 (8.08–9.27)      | 836          | 280            | 555                |
| P runner prefetch            | 8.04 (7.58–8.71)      | 671          | 75             | 596                |
| **N Rolldown module runner** | **7.15 (6.78–7.97)**  | **447**      | 262            | 185                |

| Pair | Wall s per round (mean)                   | Load ms/file per round (mean)       | Fetch wait ms/file per round (mean) |
| ---- | ----------------------------------------- | ----------------------------------- | ----------------------------------- |
| C2−C | −0.53, −0.59, −1.42, −0.50, −0.68 (−0.74) | +67, −125, −12, +53, +107 (+18)     | +65, −106, −0, +54, +82 (+19)       |
| V−C  | −0.78, −1.33, −0.50, −0.81, −1.01 (−0.89) | −152, −247, −80, −226, −157 (−172)  | −101, −186, −65, −170, −120 (−128)  |
| P−C  | −1.40, −1.05, −1.06, −2.05, −1.87 (−1.48) | −316, −350, −310, −376, −332 (−337) | −68, −93, −69, −120, −88 (−88)      |
| N−C  | −2.10, −2.34, −2.75, −2.95, −1.73 (−2.37) | −532, −577, −589, −636, −470 (−561) | −478, −515, −515, −545, −438 (−498) |
| V−P  | +0.62, −0.29, +0.56, +1.24, +0.86 (+0.60) | +164, +102, +230, +150, +176 (+165) | −33, −93, +4, −50, −32 (−41)        |
| N−V  | −1.32, −1.00, −2.25, −2.14, −0.72 (−1.49) | −380, −330, −509, −410, −313 (−388) | −377, −329, −450, −375, −318 (−370) |
| N−P  | −0.70, −1.29, −1.69, −0.90, +0.13 (−0.89) | −216, −228, −279, −260, −137 (−224) | −410, −422, −446, −426, −350 (−411) |

**A/A.** Load per file, C2−C: −125 to +107 ms. Beyond that spread: V−C in 4 of 5 rounds (r3, −80, is not), P−C, N−C,
N−V and N−P in 5 of 5, V−P in 4 of 5 (r2, +102, is not). Wall: C2 was faster than C in every round by 0.50–1.42 s, an
offset between identical sides as in the earlier svelte.dev runs, so wall differences under about 1.4 s are not
established. Only N−C (−1.73 to −2.95 s) exceeds it in every round; V−C does in none.

**Where V's time goes.** V's fetch wait (555 ms/file) is close to P's (596): one `fetchModuleGraph` per test file,
which the worker waits on before linking, while the server transforms the graph. P overlaps fetching with evaluation,
so its import phase is 75 ms against V's 280. N's server work (Rolldown's compile of the file's graph) is 185 ms.
Phases: load = setup + collect, fetch wait = Vitest's `durations.fetch` over setup + collect (for V, the graph RPC;
for N, the payload RPC, see Setup), import = load − fetch wait. Memory was not measured.

**Test results:** identical on every side and in every round: 8 timed files, 93 tests passed.

## Full suite (one run per side, `CHECKPOINT.md`, `full/`)

Every side: svelte.dev 3 files passed, 2 failed (34 tests passed, 3 failed); repl 1 file, 12 tests passed; site-kit
4 files, 51 tests passed. The 3 failing tests (`apps/svelte.dev/src/lib/server/renderer.spec.ts`,
`apps/svelte.dev/vercel.test.ts`) fail on every side, as in the repository at this commit; these 2 files are the only
ones excluded from timing (`timed-files.txt`). V and N fail nothing beyond classic.

## Setup

| Side  | Vite                                                                                          | Vitest config                                               | Env                               |
| ----- | --------------------------------------------------------------------------------------------- | ----------------------------------------------------------- | --------------------------------- |
| C, C2 | Dunqing/vite `b0fee68` + `vitest-rolldown-bundled/vite-b0fee68-ssr-chunk-cache.diff` (vite-M) | the project's own                                           |                                   |
| V     | vite-M                                                                                        | `vitest.lazy.config.mjs` (`experimental.lazyImports: true`) |                                   |
| P     | `b0fee68` + `435ab59`'s diff (vite-P)                                                         | the project's own                                           |                                   |
| N     | vite-M                                                                                        | `vitest.runner.config.mjs`                                  | `VITEST_ROLLDOWN_MODULE_RUNNER=1` |

- **Vitest:** vitest-dev/vitest `refs/pull/12149/head` = `4e8041b` (5.2.0-beta.1), `pnpm install --frozen-lockfile &&
  pnpm build`. The app's two Vitest 4.1.8 packages are symlinks to `packages/vitest` of this build; every Vite the app
  or this Vitest resolves is a symlink to the side's Vite build (`scripts/link.sh`). Patches on every side, each active
  only on its side: `patch-vitest-static-imports.mjs` (P), `patch-vitest5-rolldown-module-runner.mjs` +
  `vitest-rolldown-runner.js` (N; the nuxt 5.1.2 port applied unchanged, all anchors matched), `patch-vitest-trace.mjs`
  (one line, prints only with `V12149_TRACE=1`).
- **N's fetch wait** is new in this harness: `vitest-rolldown-runner.js` adds the payload RPC's duration to Vitest's
  `durations.fetch`, as the classic and #12149 runners do for theirs. Load is unaffected.
- **V's config:** `lazyImports` has no CLI mapping in #12149, so V uses a config wrapper. A check run with
  `V12149_TRACE=1` logged one `fetchModuleGraph` per test file on V and none on C.
- **Rolldown:** Dunqing/rolldown `feat/dev-module-runner` `1f268ae3` (cabdc773 + prototypes/rolldown-module-runner
  0001–0009), release binding, linked into both Vite builds for every side; the run script checks the links,
  realpaths and `prefetchImports` (P only) before every project run.
- **App:** sveltejs/svelte.dev `7fb7bc77`, `static/svelte-template.json` generated first. N's config:
  `scripts/runner-config.mjs` (the nuxt version: externals only `.js`/`.cjs`/`.mjs`/`.node`/`.wasm` files in node_modules).
- **Order:** warm-up r0 (discarded), then 5 rounds with the side list C C2 V P N rotated by one each round; the 3
  projects' `vitest run --no-fsModuleCache` one after another; wall = sum of the 3 processes.
- Scripts: `../scripts/rounds-svelte.sh`, `../scripts/summ-svelte.mjs`. Data: `runs/` (`summary.md`, `results.jsonl`,
  logs, phases).
