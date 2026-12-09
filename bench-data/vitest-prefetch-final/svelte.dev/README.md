# Vitest on svelte.dev: module runner prefetch, final commit (limit of 64)

Rerun of [bench-data/vitest-prefetch/svelte.dev](../../vitest-prefetch/svelte.dev/README.md) with B built from the final prefetch commit. Same setup (project `7fb7bc77`, Vitest 4.1.8, staticImports passthrough patch on B only, fetch-timing patch on all sides, cache off by default and warm fs cache, 5 rounds rotated A/A2/B after a discarded warm-up, wall time = sum of the three `vitest run`s). Only B changed: 435ab59 (limit of 64 prefetches at once + pre-transform skip, on top of 7ef42b1 and the earlier 7dff772 build) instead of 7dff772.

Measured 2026-12-09 in a Claude Code cloud container (4 vCPU Xeon, Linux 6.18.44), Node v24.22.3, pnpm 12.23.0. This container is faster than the one in the earlier run (A is 8.8 s here, 12.0 s then), so compare changes, not seconds. `run.sh` checked every run that the linked build was the side's commit, `prefetchImports` only on B, 6 patch markers only on B, timing patch everywhere; no VERIFY-FAIL.

## Result

| Cache state                   | Wall s, A / A2 / B | B−A wall s per round (mean)                     | A2−A wall s per round (mean)              | Load ms/file, A / A2 / B | B−A load per round (mean)           | A2−A load per round (mean)    |
| ----------------------------- | ------------------ | ----------------------------------------------- | ----------------------------------------- | ------------------------ | ----------------------------------- | ----------------------------- |
| fs module cache off (default) | 8.82 / 8.92 / 7.40 | −1.11, −1.82, −1.07, −0.99, −2.10 (−1.42, −16%) | +0.05, −0.33, +0.50, +0.29, −0.02 (+0.10) | 1002 / 1033 / 664        | −270, −420, −256, −303, −440 (−338) | +19, −34, +57, +110, +2 (+31) |
| fs module cache on, warm      | 7.04 / 6.91 / 6.34 | −0.49, −0.46, −1.23, −0.28, −1.02 (−0.70, −10%) | +0.56, −0.09, −0.87, +0.20, −0.44 (−0.13) | 560 / 573 / 413          | −132, −114, −212, −111, −170 (−148) | +79, +55, −43, −2, −26 (+13)  |

- No cache: wall time is beyond the A/A spread (|B−A| > that round's |A2−A|) in 5 of 5 rounds, and larger than the largest A2−A difference (0.50 s) in 5 of 5. Load per file: 5 of 5, and beyond the largest A2−A (110 ms) in 5 of 5.
- Warm cache: wall time is beyond the round's A/A difference in 4 of 5 rounds and beyond the largest (0.87 s) in 2 of 5, so the wall-time drop is not established; load per file is beyond the A/A spread (max 79 ms) in 5 of 5 rounds.
- Prefetch ran on B (`runs/diag/summary.txt`, counted by instrumenting B's runner, restored byte-identical): no cache 919 prefetches / 1,610 fetches in svelte.dev, 2 / 3 repl, 1,327 / 2,274 site-kit; without the Vitest patch 0 prefetches and 1,872 / 3 / 2,680 fetches.
- Test results are identical in all 30 measured runs (and the warm-ups): svelte.dev 3 failed | 34 passed (37), repl 12 passed (12), site-kit 51 passed (51). The same 3 failures as in the earlier run.

## Against the earlier 7dff772 run (no limit)

|                          | 7dff772 (earlier)         | 435ab59 (now)                   |
| ------------------------ | ------------------------- | ------------------------------- |
| Wall change, cache off   | −1.91 s (−16%)            | −1.42 s (−16%)                  |
| Wall change, warm        | −0.84 s (not established) | −0.70 s (−10%, not established) |
| Load per file, cache off | −556 ms                   | −338 ms                         |
| Load per file, warm      | −216 ms                   | −148 ms                         |

The wall-time change in percent is the same without a cache (−16%) and similar warm; the per-file load reduction is smaller in this run, but the container is faster (A's load is 1002 ms here against 1457 ms), the reduction relative to A is 34% vs 38% without a cache and 26% vs 30% warm. The two runs are on different machine states, so this is not a measured effect of the limit.

Data: `runs/summary.md` (full tables), `runs/<state>/results.jsonl`, logs, `*.phase.json`. Scripts in `scripts/` are the earlier ones; only `run.sh`'s expected B commit changed (7dff772 → 435ab59). Patches: `vitest-4.1.8-*.diff`.
