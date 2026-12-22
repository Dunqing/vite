# Payload files and line maps

Two changes on the Vitest side of the module runner (`bench-data/vitest-compat/scripts-pull/`), measured 2026-12-22.
Rolldown and Vite are unchanged.

1. **Payload files** (`RMR_PAYLOAD_FILES=0` turns them off). The server writes a payload's code and source map to one
   private temporary file, and the RPC answer names it. The worker opens it, deletes it, runs the code and reads the map
   only when a stack trace needs it. Payloads under 64 KB stay in the answer, and so does every payload of a worker that
   cannot read the file or after a write error.
2. **Line maps** (`RMR_LINE_MAPS=0` turns them off). A stack frame decodes one line of the payload's map. The lines
   above it are only summed up, because each position in a map is relative to the one before.

## Result

Both changes on, against both off. 12 rounds, ± standard error.

| nuxt `unit`, 306 files        | before   | after    | difference        |
| ----------------------------- | -------- | -------- | ----------------- |
| Wall                          | 123.0 s  | 119.7 s  | −3.3 ± 2.2 s      |
| Load per file                 | 187.8 ms | 182.1 ms | −5.7 ± 4.1 ms     |
| of which waiting for code     | 48.4 ms  | 42.4 ms  | **−6.0 ± 1.2 ms** |
| Tests per file                | 1157 ms  | 1123 ms  | −34 ± 21 ms       |
| Peak memory, largest worker   | 1490 MB  | 1367 MB  | **−123 ± 15 MB**  |
| Peak memory, workers together | 3563 MB  | 3151 MB  | **−412 ± 54 MB**  |
| Peak memory, main process     | 847 MB   | 837 MB   | −10 ± 4 MB        |
| Peak temporary disk           | 0        | 22 MB    | +22 MB            |

- **No measured end-to-end gain.** The wall time difference is within the noise.
- **Tests that read a stack are faster.** 105 of the 306 files do. In the 75 of them whose tests take under 1.5 s the
  tests take 35 ± 6 ms less per file, and the gap to classic goes from +43 ± 11 ms to +8 ± 11. Over all 105 it is −93 ± 49
  ms: a few long tests vary by seconds.
- **Against `lazyImports`** load per file is still behind, by 10.4 ± 3.3 ms, from 16.1 ± 3.1 before. Wall time is level
  (+0.9 ± 1.5 s).
- **Against classic** load is 46 ± 5 ms per file faster. Wall is −3.0 ± 2.6 s, within the noise. The largest worker peaks
  154 ± 15 MB lower, the main process 50 ± 4 MB higher.
- **svelte.dev: nothing changes.** Wall +0.1 ± 0.2 s, load +6 ± 13 ms per file. Tests are +1.8 ± 0.8 ms per file, about two
  standard errors. Before and after, wall is about 6.5 s against 9.4 s on classic and 8.2 s with `lazyImports`.

## Each change alone

| against both off                              | payload files | line maps    | both         |
| --------------------------------------------- | ------------- | ------------ | ------------ |
| nuxt load only: waiting for code, ms per file | −3.6 ± 1.0    | −0.8 ± 1.0   | −4.3 ± 1.2   |
| nuxt load only: load, ms per file             | +0.4 ± 3.6    | −3.9 ± 2.9   | −3.5 ± 3.8   |
| 75 stack-reading files: waiting for code      | −10.1 ± 2.3   | +4.2 ± 5.1   | −5.9 ± 4.0   |
| 75 stack-reading files: tests, ms per file    | +3.2 ± 10.1   | −19.5 ± 16.5 | −41.7 ± 12.7 |
| 75 stack-reading files: workers together, MB  | −39 ± 12      | −84 ± 22     | −117 ± 22    |

- Payload files alone shorten the wait for code by a few ms per file. No gain in load or wall time shows beyond the noise.
- Line maps alone save memory. Their effect on test time is within the noise in this set. The gain with both on is clear, but
  these runs do not show how it splits between the two.

## Recommendation

Keep line maps: they are self-contained, use no disk, and are the part aimed at the slower stack traces. Payload files are a weaker case:
a few ms of waiting per file and some memory, no wall time, for temporary files that need cleanup. Keep them in the harness,
switchable, and leave them out of a first Vitest PR unless the memory matters.

## Not worth building

Reusing identical payloads: a nuxt run has 721 payloads, 399 of them distinct. The repeats are nearly all the same 2.8 KB
setup payload, which stays in the answer.

## Checks

- Same 10 runner-only files in the three compatibility suites as `bench-data/vitest-compat/pull-61f68d34/`, compared test by
  test, with no new failures. nuxt `unit`, all files: 326 passed and 1 skipped on both sides. svelte.dev and the mock fixture pass.
- `scripts-pull/tests/`: 30 tests, among them stack traces, inline snapshots, `vi.mock` importers, code frames,
  `vi.resetModules`, watch reruns, crashed and killed processes, and unreadable or unwritable files.
- Two of the timed runs had a failed test, the same one in `nitro-server/test/hooks-compat.test.ts`: once with line maps
  only and once on classic. That file also failed once on classic in `../nuxt-test-time/`. Both runs are kept.

## Limits

- A nuxt run writes about 330 MB to the temporary directory in total (236 files, counted from the payloads of an
  earlier recorded run). At most 22 MB exist at once.
- Windows is not tested.
- Coverage of payload code is not mapped, with or without these changes.
- A test that replaces Node's internal file system binding or closes the open file loses the map of that payload; its
  frames then stay unmapped.
- If the main process is killed, its files stay until the next run removes them.
- Older harness bug, left alone: the mocker's `getImporter` reads `process.env` on each call, so `vi.doMock` or
  `vi.importActual` may fail while a test has replaced `process` (from reading the code, not reproduced).
- Older runner limit, left alone: a helper module that calls `vi.doMock` and has other imports fails with
  `Cannot access '__vi_import_0__' before initialization`, because a static importer does not wait for a dependency's
  top-level `await`. Classic passes.

## Method

Rolldown `61f68d34`, Vite `833c1f0`, Vitest #12149 `4e8041b` with the scripts-pull patch of `694bdb9a`, Node 24.22.3, 4 vCPU, one run at a time.
B = both changes off, F = payload files, L = line maps, N = both, C = classic, V = `lazyImports`. A warm-up round, then 12
rounds with every variant equally often in each position and after each other variant. The round count was fixed before
any result was seen. Memory and disk were sampled every 200 ms. All tables: [tables.md](tables.md). Raw data:
`runs.tar.gz`; scripts: `scripts/`.
