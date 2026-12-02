# svelte.dev dev SSR: fetchModule count fix on e06f75a

The branch was rewritten to `e06f75a` (prefetch without queue or limit, on
vitejs/vite main `7ef42b1`). It still sent more `fetchModule` requests than
main on the tutorial page in about half the runs, up to 2,760 against 2,337. The
cause is the one in `../fetch-count-fix/`: two imports run at once and share a
module. One import fetches it and the other evaluates it, so the evaluating
import doesn't see the fetched-ahead results.

Fix: Dunqing/vite `feat/module-runner-prefetch` `b8094e0`, which amends `e06f75a`.
The runner records the load that fetched each module (`fetchedIn`), and
`directRequest` uses that load's fetched-ahead imports. The commit adds a test
that fails on `e06f75a` (12–13 calls against 11 without `staticImports`).

## Setup and builds

The app and setup are the same as in `../fetch-count-fix/README.md`: svelte.dev
`7fb7bc7`, SvelteKit 3.4.1, Node 24.23.0, and a 4 vCPU cloud VM. Each side was
built with `./node_modules/.bin/rolldown --config rolldown.config.ts` in
`packages/vite`, one worktree each:

- A, A2: main `342ad04`, two separate builds. `packages/vite` is identical to
  `7ef42b1`, which differs only in a playground test.
- E: `e06f75a`. Build log: `builds/e06-bench-build.log`.
- F: `b8094e0`, the fix. Build log: `builds/fix-bench-build.log`.

`rounds-e06.sh` runs a warm-up round 0 and then 10 rounds, rotating the order
of A, E, A2 and F each round. Each round measures both pages with a fresh and a
kept dep cache, one `vite dev` process per measurement. `summarize-e06.mjs`
produces `runs/summary.md`. `runs/pre-check-5-rounds.jsonl` is an earlier
5-round check of the tutorial page only, comparing A, E and F.

## Results (10 rounds, all numbers from this run)

`fetchModule` calls before the first response, 20 runs per side and page:

| page     | A, A2 (main) | E (`e06f75a`)                    | F (`b8094e0`) |
| -------- | ------------ | -------------------------------- | ------------- |
| `/`      | 2,037        | 1,980–1,988                      | 1,982–1,990   |
| tutorial | 2,337        | 2,263–2,760, 12 of 20 above main | 2,256–2,268   |

Cold first response, paired per-round median ratios:

| page     | cache | E/A   | F/A   | F/E   | A2/A  |
| -------- | ----- | ----- | ----- | ----- | ----- |
| tutorial | fresh | 0.747 | 0.781 | 0.983 | 0.963 |
| tutorial | kept  | 0.768 | 0.792 | 0.987 | 0.995 |
| `/`      | fresh | 0.725 | 0.713 | 0.973 | 1.011 |
| `/`      | kept  | 0.726 | 0.729 | 1.007 | 1.019 |

The F and E medians are within the A/A noise. The full table, with medians and
ranges in ms, is in `runs/summary.md`. On each page, the cold HTML of all 80
runs is byte-identical once SvelteKit's `version` timestamp is normalized, with
the same hashes as earlier runs. The server logs contain no errors or warnings.
