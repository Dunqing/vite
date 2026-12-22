# Module runner prefetch: re-measure on Vite main (vite#24373)

State on 2026-12-22, handed over before the measured rounds. **No timing result exists yet**: `trial/` holds one
unrepeated run per side, only to show that every suite runs. Do not quote it.

## Done

- Rebase: `wip/module-runner-prefetch-rebased-2026-12-22` a8eef3853, on Vite main 52ae00d49. `feat/module-runner-prefetch`
  (435ab59) is untouched. Conflicts: three in `runner.ts`, all additive (new bundled-dev fields, the runtime reset in
  `import()`, the generation check); `_importPayload` passes a fourth argument; bundle limit 79 -> 81 kB (80.43 kB).
- Unit tests: 1411 pass, 35 fail, and the same 35 fail on plain main (create-vite CLI, IPv6 in `http.spec`). The 14
  prefetch specs pass. Types and format are clean.
- Not run: the playground tests. They need Playwright's Chromium, and its download is turned off on that machine.
- vite#23822 (draft, one commit, last updated 2026-10-18) conflicts with main. Ported in `vite-23822/`; its
  runtime tests pass there. 0002 also removes its "only with HMR" check, for a like-for-like comparison.

## Earlier decisions and facts

- Nothing found that drops or settles this work. `handoff/prefetch-proposal.md` on `wip/module-runner-reuse-prototype-data` has the
  history and the Dec 9 numbers; per-project READMEs are on `wip/vitest-prefetch-final-*`.
- Dec 9, 435ab59 against 7ef42b1: vinext integration -16.6% cold / -15.1% warm, svelte.dev -16% cold, elk -11.8% cold; vinext
  unit -3.5% (not firm); react-router and tanstack within noise.
- vite#24094 (someone else's, open) turns pre-transform on for SSR by default. Earlier data says it matches prefetch for
  in-process framework SSR. Vitest forces pre-transform off, so prefetch's own case is Vitest and workerd.
- Our branch needs a Vitest change (pass `staticImports` through `getCachedResult` and the fs cache). Without it Vitest prefetches
  nothing. vite#23822 reads the imports from the code, so it needs no Vitest change, but it is off without HMR, and Vitest runs without HMR.
- Rolldown module runner on nuxt (`prototypes/rolldown-module-runner/upstream/perf/rebased-2026-12/nuxt-test-time` on the prototype-data branch),
  12 pairs: load -42 ms/file, wall -3.2 s with an interval that includes 0, peak memory +79 MB.

## Sides

| side | build | Vitest |
| --- | --- | --- |
| A, A2 | main 52ae00d49, two byte-identical builds | stock |
| B | a8eef3853 | `patch-vitest4-static-imports.mjs` |
| C | main + 0001 | stock |
| N | main + 0001 + 0002 | stock |

## Setup

Scripts use fixed paths under `/home/claude`: builds in `vite-a`, `vite-a2`, `vite` (B), `vite-c`, `vite-cn`; projects in `proj/<name>`;
scripts in `h/`; Node 24 in `node24/` (npm package `node@24`).

1. Build each side: frozen install, then in `packages/vite` `../../node_modules/.bin/rolldown --config rolldown.config.ts`.
2. Bundle each side's runner to `h/mr/<side>.js`: `rolldown <build>/dist/node/module-runner.js --format esm --platform neutral -o mr/<side>.js`.
   `run.py` swaps it into `@cloudflare/vite-plugin`, which carries its own copy.
3. Clone and frozen-install the projects:

| project | commit | Vitest | Node | pnpm | suite |
| --- | --- | --- | --- | --- | --- |
| sveltejs/svelte.dev | 7fb7bc77 | 4.1.8 | 24 | 12.23.0 (10.x can't read its lockfile) | all |
| elk-zone/elk | dd8bd81 | 4.1.11 | 22 | 11.6.0 | all |
| remix-run/react-router-website | 8186f93 | 4.1.4 | 24 | 11.4.0 | all |
| TanStack/tanstack.com | 668a8e5 | 4.1.11 | 22 | 11.1.0 | chat |
| LubomirGeorgiev/cloudflare-workers-nextjs-saas-template | c2d247d | 4.1.12 | 22 | 10.28.0 worked | unit, integration |

4. svelte.dev also needs `node apps/svelte.dev/scripts/get_svelte_template.js` once.
5. `bash rounds.sh <project> <suite> <cold|warm> 0 <n> A A2 B [C N]`, then `python3 summ.py`. Round 0 is a warm-up; sides rotate. Label
   `smoke` rows are not excluded by `summ.py`, so start with an empty `out/`.

## Known behaviour

- svelte.dev: 3 tests fail on every side; tanstack: 3 fail on every side. Same as in the Dec 9 runs.
- elk: 53/53 pass, but the run exits 1 with 7 unhandled errors, because a test asks `m.webtoo.ls` and that lookup failed there. The Dec 9 runs exited 0.
- CPU is user + system time of all child processes that were waited for.
- Telemetry is turned off in `run.py`, and Nx Cloud through `NX_NO_CLOUD`.
- `warm` (fs module cache on) and prefetch counts have not been tried with these scripts yet.

## Left to do

1. Cold and warm rounds for all six suites, with A2 beside B, and pass counts compared.
2. C and N on at least svelte.dev and elk. Confirm C prefetches nothing under Vitest.
3. Playground SSR and HMR tests on a machine with Chromium.
4. Decide: open the PR, change it first, or drop it.
