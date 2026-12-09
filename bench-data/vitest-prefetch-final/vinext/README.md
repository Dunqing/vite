# Vitest 4 with the final module runner prefetch (limit of 64 + pre-transform skip): vinext template

Rerun of `bench-data/vitest-prefetch/vinext` with side B built from 435ab59 instead of 7dff772. Measured 2026-12-09 in one
cloud session (4 vCPU, Node v22.23.5). Everything else is as in the earlier README: project
LubomirGeorgiev/cloudflare-workers-nextjs-saas-template at c2d247d (Vitest 4.1.12, `@cloudflare/vitest-plugin` 1.9.2),
pnpm 12.23.0 install, offline runs, cold = project default (no fs module cache), warm = fs module cache on,
warm-up w0 + r1–r5 with side order rotated, `--reporter=dot` plus the fetch-wait measurement patch on every side, the
static-imports Vitest patch on B in the warm state only, verification per run (`scripts/ph.sh`).

| side | commit  | worktree                         |
| ---- | ------- | -------------------------------- |
| A    | 7ef42b1 | /home/user/vite-a                |
| A2   | 7ef42b1 | /home/user/vite-a2 (A/A control) |
| B    | 435ab59 | /home/user/vite-p2               |

Differences from the earlier run: B's commit, and `@cloudflare/vite-plugin` ships its own bundled copy of Vite's module
runner into workerd (`dist/workers/runner-worker/module-runner.js`, Vite 8.3.4 inside). Each side's
`dist/node/module-runner.js` was re-bundled with `rolldown --format esm --platform neutral`
(`module-runner-bundles/`) and swapped in per run by `ph.sh` (the file is replaced, not edited in place: it is a hard
link into the pnpm store). Verified per run: `prefetchImports` is absent from that file on A/A2 and present on B. The
earlier README does not say whether the earlier integration runs had this swap, so the integration comparison with
7dff772 is not strictly like for like.

## Answer

The prefetch ran on B (counts below), test results were identical on every side, and B's wall time is lower on
integration in every round. Unit is a small gain cold and none warm.

| suite, cache state   | A / A2 / B mean wall s | B−A wall (% of A) | per round B−A s                        | A2−A per round s                   | load ms/file B−A (A2−A)  |
| -------------------- | ---------------------- | ----------------- | -------------------------------------- | ---------------------------------- | ------------------------ |
| unit, cold (default) | 24.89 / 24.42 / 24.02  | −0.87 s (−3.5%)   | −0.14, −0.68, −2.22, −0.72, −0.61      | +0.46, −0.59, −0.62, +0.07, −1.68  | −13.1, 5/5 rounds (−3.3) |
| unit, warm           | 23.44 / 24.21 / 23.55  | +0.11 s (+0.5%)   | +1.03, −1.42, +0.77, +0.53, −0.37      | −0.04, +1.38, −0.74, +2.61, +0.62  | −7.0, 5/5 rounds (+3.9)  |
| integration, cold    | 82.21 / 81.61 / 68.56  | −13.64 s (−16.6%) | −11.47, −14.63, −17.60, −13.90, −10.63 | −1.00, +1.17, −1.34, −0.96, −0.83  | −686, 5/5 rounds (−38)   |
| integration, warm    | 78.29 / 74.90 / 66.50  | −11.79 s (−15.1%) | −11.55, −10.38, −12.00, −13.03, −11.97 | +1.30, +1.65, −16.22, −4.35, +0.71 | −641, 5/5 rounds (−110)  |

- **Noise.** Beyond A/A means B−A is outside the A2−A range in every round: integration cold (A/A ≤ 1.3 s vs B −10.6 … −17.6) and
  integration warm. Unit cold is 5/5 negative but 3 rounds are inside the A/A spread (±1.7 s): small, not firmly established.
  Unit warm is within noise (mixed sign, A/A spread up to 2.6 s). No extra rounds were run: 5 rounds were enough for integration (below).
- **Integration modes.** Main was bimodal in the earlier run (6 of 24 A/A2 runs at 68–75 s). Here, counting all 24 A/A2
  runs (w0 and r1–r5, both states): cold 0 of 12 below 76 s (77.7–86.3 s); warm 4 of 12 below 76 s (w0 A2 69.4, r1 A 74.3,
  r1 A2 75.6, r3 A2 62.0), of which only 2 are clearly in the earlier fast mode (<70 s). The other 20 are 76–86 s.
  B: 12 of 12 runs are at 53.9–70.5 s, i.e. none in main's slow range. In the one round where an A/A2 run was
  fast (warm r3 A2 62.0 s), B (66.2 s) was 4.2 s slower than it, as in the earlier run (5 s). So B again mostly removes main's slow mode and
  does not beat its fast mode; 5 rounds were enough to say B is lower than the usual main range.
- **Prefetch ran** (counting copy of B's module runner, node side and bundled workerd side, one run each, label `cnt`;
  not part of the measured stats):

  | run              | prefetches issued / used | rpc fetches        | earlier (7dff772) issued |
  | ---------------- | ------------------------ | ------------------ | ------------------------ |
  | unit cold        | 5,321 / 5,321            | 4,961 (A: 4,961)   | 5,312                    |
  | integration cold | 45,531 / 45,531          | 28,077 (A: 28,077) | 48,610                   |

  Every measured B run also passed the per-run check (`prefetchImports` in the Vite and the bundled runner; patch line counts).

- **Test results** identical on all sides and all 60 measured runs (and the w0 warm-ups): unit 267 files passed, 2659 passed | 34 skipped (2693);
  integration 57 files passed, 577 passed | 12 skipped (589). Every run exited 0.

## Comparison with the earlier B (7dff772) numbers

| suite, state      | B−A wall, 7dff772 | B−A wall, 435ab59 | B−A load ms/file, 7dff772 | 435ab59 |
| ----------------- | ----------------- | ----------------- | ------------------------- | ------- |
| unit, cold        | −1.92 s (−6.8%)   | −0.87 s (−3.5%)   | −18.9                     | −13.1   |
| unit, warm        | −0.48 s (−2.0%)   | +0.11 s (+0.5%)   | −10.1                     | −7.0    |
| integration, cold | −15.72 s (−17.3%) | −13.64 s (−16.6%) | −737                      | −686    |
| integration, warm | −11.87 s (−13.7%) | −11.79 s (−15.1%) | −615                      | −641    |

Integration is unchanged within noise. Unit shows a smaller gain than before (the earlier A means were 28.0 / 24.3 s, now
24.9 / 23.4 s; the machine, not the commit, may account for part of that: A itself moved by 3 s cold). Fetch wait on B is
+42 ms/file (cold) vs +44 earlier; import time −55 ms/file vs −63.

## Files

`summary.md` (per state tables and paired differences), `runs/<suite>-<state>/` (`results.jsonl`, per-run
`*.phase.json`, `rounds.log`; label `cnt` and `w0` rows are not in the stats), `runs/logs.tgz` (every Vitest log),
`scripts/` (as before, `ph.sh` with the `@cloudflare/vite-plugin` swap and B = vite-p2 435ab59; `paths.env`),
`module-runner-bundles/` (the rolldown bundles per side; `-b.orig.js` is the uninstrumented B).
