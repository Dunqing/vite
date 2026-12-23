# Static import prefetch: re-measurement, 2026-12-22

Builds: A and A2 = main 52ae00d4 (identical), B = a8eef385 (prefetch), D = #23822 (7b48244bb) ported to 52ae00d4,
N = D without its HMR check, F = B + `start-guard.patch`.

- `summary.txt`: all timed rounds. `summary-fix.txt`: F against B and base. Raw rows are in `data/` (label `r0` is a discarded warm-up).
- `harness/bench.py` runs each project's own Vitest and swaps only the Vite build. Paths assume `/home/user/bench`.
- `start-guard.patch`: B checks whether a module is already loaded when it queues a fetch, not when the fetch starts.
  With more than 64 fetches waiting, a mocked module's empty result can replace the `importOriginal` code before it is
  evaluated. `harness/race.mjs B 64` shows it (5 of 80 interleavings); `race.mjs F 64` doesn't..

The fix and a regression test are now in the prefetch commit `4a3cba37af1c8f88d8437a858593bc9dc479cfd5`, which this branch contains.
