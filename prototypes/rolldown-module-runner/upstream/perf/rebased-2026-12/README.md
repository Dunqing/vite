# Timing after the rebase onto Rolldown 7354b4bb

Measured 2026-12-22, 03:42–04:49 UTC (order check 04:50–04:54), in a Claude Code cloud container: 4 vCPU, 15 GB RAM,
Node v24.22.3, otherwise idle. Compare numbers only within this run: classic itself is slower here than in
`../render-reuse/` (nuxt load 239 against 215 ms per file), on another machine and another Rolldown.

## Result

- **The rebase changed nothing measurable.** Module runner on the rebased build against the previous build `ea1598b8`:
  nuxt load +0 ms per file and wall −0.4 s, svelte.dev load −13 ms per file, all with mixed signs per round; memory
  848 against 849 MB.
- **nuxt: module runner loads 31 ms per file faster than classic, 25 ms slower than `lazyImports`**, beyond the
  A/A spread in every round. Total wall time is not better: the mean is 4.8 s above classic (three rounds slower, two
  faster; A/A −7.6 to +5.4 s) and 9.7 s above `lazyImports`, slower in all five rounds. Test time was higher too
  (1193 against 1134 ms per file).
- **Follow-ups on nuxt.** Over 12 pairs on `61f68d34` neither difference repeated: wall −3.2 s and tests −13 ms per file
  against classic, both within the noise (`nuxt-test-time/`). The load gap to `lazyImports` did, at +20 ms per file, and
  comes from payload delivery and from work `lazyImports` skips (`nuxt-vs-lazyimports/`).
- **Payload files and line maps** on the Vitest side, 12 rounds: faster stack traces and 123 MB less in the largest
  worker, no wall-time gain beyond the noise (`payload-files/`).
- **svelte.dev: module runner loads 737 ms per file faster than classic and 410 ms faster than `lazyImports`.** Wall
  is 7.1 s against 10.0 s and 8.6 s.
- **Memory on nuxt: about 64 MB more** in the main process than classic (848 against 784 MB), 57 MB more than
  `lazyImports`.

## Sides

| Side  | What runs                                                  | Rolldown   |
| ----- | ---------------------------------------------------------- | ---------- |
| C     | Vitest's classic runner                                    | `dbce81a2` |
| C2    | C again: the A/A spread                                    | `dbce81a2` |
| V     | vitest#12149 `lazyImports`                                 | `dbce81a2` |
| N     | Rolldown's module runner, rebased `feat/dev-module-runner` | `dbce81a2` |
| Nprev | Rolldown's module runner, the branch before the rebase     | `ea1598b8` |

Vite 833c1f0 and Vitest 4e8041b with the scripts-pull patch on every side. `dbce81a2` is 16 commits on rolldown main
`7354b4bb`; `ea1598b8` the same 16 on `8f03933d`. `lazyEvaluation` was off on N and Nprev: `runner-config.mjs` turns it
on only for `ROLLDOWN_LAZY_EVALUATION=1`, which `scripts/common.sh` unsets. `globalThisAsTopLevelThis` was at the
harness default (on), with the empty runner entry.

## nuxt `unit` (306 timed files, `--maxWorkers=4`)

Load = setup + collect per test file. Means of r1–r5; r0 is a discarded warm-up. From `nuxt/summary.md`:

| Side  | Wall s mean (min–max)  | Load ms/file | Import ms/file | Fetch wait ms/file | Tests ms/file | Main-process peak RSS MB |
| ----- | ---------------------- | ------------ | -------------- | ------------------ | ------------- | ------------------------ |
| C     | 124.81 (114.67–131.77) | 239          | 135.6          | 72.3               | 1134          | 784 (774–794)            |
| C2    | 124.79 (114.96–132.97) | 241          | 138.1          | 71.9               | 1134          | 783 (761–799)            |
| V     | 119.97 (107.94–131.17) | 183          | 101.2          | 40.4               | 1118          | 791 (778–809)            |
| N     | 129.63 (115.68–141.90) | 208          | 112.5          | 52.9               | 1193          | 848 (836–858)            |
| Nprev | 130.07 (120.61–133.89) | 208          | 112.6          | 51.7               | 1198          | 849 (829–866)            |

| Pair    | Load ms/file per round  | Mean | Wall s per round               | Mean |
| ------- | ----------------------- | ---- | ------------------------------ | ---- |
| C2−C    | +11, +5, +1, −5, −1     | +2   | +5.4, +2.6, +2.0, −7.6, −2.5   | −0.0 |
| V−C     | −30, −51, −59, −78, −66 | −57  | +8.0, +2.0, −6.3, −18.4, −9.5  | −4.8 |
| N−C     | −16, −26, −35, −33, −47 | −31  | +12.1, +12.8, +2.7, −1.6, −1.8 | +4.8 |
| Nprev−C | −1, −40, −49, −32, −36  | −32  | +19.1, +3.1, −1.1, +2.1, +3.1  | +5.3 |
| N−V     | +14, +25, +24, +46, +19 | +25  | +4.1, +10.7, +9.0, +16.8, +7.8 | +9.7 |
| N−Nprev | −15, +14, +14, −1, −11  | +0   | −7.0, +9.6, +3.9, −3.8, −4.9   | −0.4 |

Every run passed 306 files and 4545 tests (8 skipped). One run, r3 Nprev, still exited 1 on an unhandled rejection:
nuxt's `layer-aliasing.test.ts` removed its temporary directory while Vite's dependency optimizer was writing into it
("Failed to write file … No such file or directory"). It happened once in 30 runs, on the previous build, outside the
module runner; the run is kept.

## svelte.dev (8 timed files in 3 projects)

Every run exited 0 with 8 files and 93 tests. From `svelte.dev/summary.md`:

| Side  | Wall s mean (min–max) | Load ms/file | Import ms/file | Fetch wait ms/file |
| ----- | --------------------- | ------------ | -------------- | ------------------ |
| C     | 9.96 (9.72–10.28)     | 1167         | 355            | 812                |
| C2    | 9.42 (9.11–9.83)      | 1170         | 360            | 809                |
| V     | 8.63 (8.28–9.57)      | 839          | 278            | 561                |
| N     | 7.14 (6.84–7.42)      | 429          | 328            | 101                |
| Nprev | 6.26 (6.01–6.90)      | 442          | 335            | 107                |

| Pair    | Load ms/file per round       | Mean | Wall s per round                  | Mean  |
| ------- | ---------------------------- | ---- | --------------------------------- | ----- |
| C2−C    | +6, −33, +0, +13, +26        | +3   | −0.39, −0.08, −0.75, −0.85, −0.61 | −0.54 |
| V−C     | −265, −342, −368, −359, −304 | −328 | −0.34, −1.46, −1.42, −1.95, −1.44 | −1.32 |
| N−C     | −729, −772, −810, −760, −617 | −737 | −2.60, −3.07, −3.00, −2.86, −2.54 | −2.81 |
| Nprev−C | −712, −697, −785, −737, −693 | −725 | −3.89, −3.64, −3.86, −4.25, −2.82 | −3.69 |
| N−V     | −463, −430, −442, −401, −312 | −410 | −2.26, −1.60, −1.58, −0.91, −1.10 | −1.49 |
| N−Nprev | −17, −74, −25, −24, +76      | −13  | +1.29, +0.57, +0.86, +1.40, +0.28 | +0.88 |

**The N−Nprev wall difference is an artifact of the order.** The rotation keeps C2 right after C and Nprev right after
N, and the second of two like sides starts faster: C2, the same build as C, also gained 0.54 s. Both gaps nearly close
in the one round where that side went first (C2 in r2, Nprev in r5). With the order swapped every round
(`svelte.dev-order/`, 8 pairs), N−Nprev is −0.08 s, standard error 0.11 s. Read wall here to about ±0.9 s; load is not
affected.

## After removing `lazyEvaluation`

The branch is now `61f68d34`: `dbce81a2` without the `lazyEvaluation` option, which was off in every run here. On
svelte.dev the two measure the same (`svelte-lazy/summary.md`: wall −0.01 s, standard error 0.07; load −3 ms/file,
standard error 12), so the numbers above, measured on `dbce81a2`, stand for it.

## Files

`<app>/results.jsonl` (wall, exit code, counts, peak RSS), `<label>-<side>*.phase.json` (phase times per file),
`builds.txt` (the build checked before each run), `logs.tar.gz`, `summary.md`. Scripts: `scripts/rounds-nuxt.sh`,
`scripts/rounds-svelte.sh`, `scripts/svelte-order.sh`, each with `NEW_SHA=dbce81a2`; `summ.mjs` and `summ-svelte.mjs`
make the summaries. Protocol as in `../render-reuse/README.md`. Main-process RSS is sampled every 200 ms.
