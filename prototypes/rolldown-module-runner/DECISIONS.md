# Decisions (coordinator log)

## 2026-12-09

- Runner gaps found on nuxt (bench-data/vitest-nuxt-module-runner/CHECKPOINT-N-failures.md, causes B and C) get fixed in Rolldown on `feat/dev-module-runner` by a new worker: non-literal `import()` resolving from the project root instead of the importing module, and module namespace getters that `vi.spyOn` cannot redefine. User's choice: "New worker fixes both".
- The nuxt benchmark times only the test files that pass on all sides (C, C2, P, N), and reports the full-suite pass/fail per side separately. User's choice: "Files passing on all sides".

## 2026-12-10

- Per-file compile cost: the Rolldown worker found no fixed per-client cost (a fresh client only re-renders, ~0.5 ms; modules are transformed once). The suspected cause of nuxt's ~25 ms per small file is waiting on the engine-wide bundler lock held through each first-visit scan, unconfirmed on nuxt. User's choice: "Confirm on nuxt first": lock wait/hold timing plus an up-front scan of all test files on the integration side, before deciding on a Rolldown redesign.
- Nuxt confirmation (bench-data/vitest-12149/nuxt/PRESCAN.md): lock wait is ~9 ms/file and option A would save ~3–9 ms/file; rendering each fresh client's whole graph is ~18 ms/file. User's choice: "Size render reuse first": an estimate of reusing rendered module code across clients, no implementation yet.
- Render reuse sized (bench/RENDER-REUSE.md). User's choice: "Parallel clone only": land the parallel AST clone on feat/dev-module-runner; no per-module render cache for now.
- Rebase onto rolldown main: main's #11944 (4dca66b9, pull-based HMR delivery and lazy compilation) removed compileEntry(file, clientId) and per-client server state; clients can only use module numbers the server handed out. User's choice: "A: port to pull protocol": the runner's transport becomes renderPatch with its own have-set, plus a host-only engine API that takes a file path; 0003/0005/0006/0008/0009 adapted on top.
