# Vitest on svelte.dev with Rolldown's module runner

Measured 2026-12-03, about 13:57–14:04 UTC, in a Claude Code cloud container: 4 vCPU Intel Xeon @ 2.30GHz, 15 GB RAM, otherwise idle. Node v24.23.0, pnpm 12.23.0, Vitest 4.1.8. Every side runs on the same Rolldown build: rolldown/rolldown `cabdc773` + the module runner commit (`prototypes/rolldown-module-runner`), release binding.

## Result

With Rolldown's module runner (N), module load per test file falls from 851 ms to 297 ms (−65%), and wall time from 7.57 s to 4.76 s (−37%). Both are beyond the A/A spread in 5 of 5 rounds. Test results are the same as the classic runner's: the same 3 svelte.dev tests fail on every side, because they fail in the repository at this commit.

N is also faster than every other side, in every round:

- than our runner prefetch (P): −268 to −372 ms load per file, −1.43 to −2.19 s wall;
- than the bundled-chunks prototype (B): −166 to −225 ms per file, −1.17 to −1.91 s wall.

B still fails 3 more tests (`import.meta`, `vi.resetModules`); N fixes both.

| Side                            | Wall s mean (min–max) | Load ms/file | svelte.dev | repl | site-kit | svelte.dev tests failed |
| ------------------------------- | --------------------- | ------------ | ---------- | ---- | -------- | ----------------------- |
| C classic                       | 7.57 (7.43–7.70)      | 851          | 704        | 29   | 1240     | 3                       |
| C2 classic (A/A)                | 6.99 (6.61–7.71)      | 865          | 733        | 27   | 1240     | 3                       |
| P runner prefetch               | 6.50 (6.33–6.66)      | 611          | 570        | 24   | 809      | 3                       |
| B bundled chunks, Vite's runner | 6.40 (6.22–6.66)      | 493          | 382        | 24   | 749      | 6                       |
| **N Rolldown module runner**    | **4.76 (4.47–5.12)**  | **297**      | 252        | 13   | 425      | 3                       |

| Pair | Wall s per round (mean)                   | Load ms/file per round (mean)       |
| ---- | ----------------------------------------- | ----------------------------------- |
| C2−C | −0.96, +0.28, −0.63, −0.75, −0.80 (−0.57) | −52, +77, +16, +37, −4 (+15)        |
| P−C  | −1.17, −0.86, −0.82, −1.32, −1.15 (−1.07) | −236, −225, −188, −227, −322 (−240) |
| B−C  | −1.12, −0.77, −1.10, −1.43, −1.41 (−1.17) | −344, −290, −356, −372, −425 (−358) |
| N−C  | −3.01, −2.56, −3.01, −2.90, −2.58 (−2.81) | −551, −516, −559, −553, −590 (−554) |
| N−P  | −1.84, −1.69, −2.19, −1.58, −1.43         | −315, −290, −372, −326, −268        |
| N−B  | −1.89, −1.78, −1.91, −1.47, −1.17         | −207, −225, −203, −181, −166        |

Test results were identical in every round on each side. Memory was not measured. Data: `runs/` (`summary.md`, `results.jsonl`, per-run logs and phases).

## How N works

**Server.** The project's `ssr` environment (Vitest's node environment) becomes a Vite bundled environment, so Vite wraps its plugins into a Rolldown dev engine. That engine gets `experimental.devMode: { lazy: true, moduleRunner: true }` (`scripts/runner-config.mjs`). Its entry `import()`s every test file, so each test file is a lazy boundary. Externals follow Vitest's defaults: `vitest`, Node builtins, and `node_modules` except Svelte packages.

**Worker.** `TestRunner.importFile` imports each test file through `ModuleRunner` (`rolldown/experimental/module-runner`), one runner per test file. `fetchPayload` is a new Vitest RPC that calls the engine's `compileEntry`: one payload for the file and its static graph. `vi.resetModules()` also calls the runner's `reset()`. Setup files still go through Vitest's runner. The Vitest patch is `vitest-4.1.8-rolldown-module-runner.diff` (3 hunks, applied with `scripts/patch-vitest4-rolldown-module-runner.mjs`, active only with `VITEST_ROLLDOWN_MODULE_RUNNER=1`).

**What N does not do, which classic does:**

- no source maps for payloads (stack traces point into the payload);
- no `import.meta.env` / `import.meta.vitest`;
- no coverage hooks;
- no watch mode;
- `vi.mock` is not wired to the runner. svelte.dev uses no mocks; the Rolldown tests cover mocking through a runner subclass.

So part of N's gain may come from work it skips. Source maps are the largest item.

## Setup

| Side  | Vite                                                                              | Vitest config               | Env                               |
| ----- | --------------------------------------------------------------------------------- | --------------------------- | --------------------------------- |
| C, C2 | Dunqing/vite main `b0fee68` + the per-chunk `ssrTransform` cache (affects only B) | the project's own           |                                   |
| P     | `b0fee68` + `435ab59`'s diff (runner prefetch)                                    | the project's own           |                                   |
| B     | as C                                                                              | `vitest.bundled.config.mjs` | `VITEST_ROLLDOWN_RUNTIME=1`       |
| N     | as C                                                                              | `vitest.runner.config.mjs`  | `VITEST_ROLLDOWN_MODULE_RUNNER=1` |

- **Shared build:** every Vite build's `rolldown` dependency is linked to the same Rolldown build (1.4.0 at `cabdc773` + the module runner commit, release binding). Classic was checked to pass with it.
- **Patches:** Vitest carries all four patches (static-imports, rolldown-runtime, module-runner, and this one) on every side. Each is active only for its side.
- **App:** sveltejs/svelte.dev `7fb7bc77f670eab419ca992eccc2b8d7b01138f6`, with the 3 projects' `vitest run` run one after another.
- **Order:** warm-up round r0 (discarded), then 5 rotated rounds. The fs module cache is off; the pool is forks.
- **Measures:** load per file = setup + collect (`scripts/phase.mjs`); wall = the sum of the 3 processes.
- **Not comparable across runs:** these numbers are a different run from `bench-data/vitest-rolldown-bundled` (Rolldown 1.3.4, debug and release differences), so compare only within this table.
