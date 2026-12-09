# Decisions (coordinator log)

## 2026-12-09

- Runner gaps found on nuxt (bench-data/vitest-nuxt-module-runner/CHECKPOINT-N-failures.md, causes B and C) get fixed in Rolldown on `feat/dev-module-runner` by a new worker: non-literal `import()` resolving from the project root instead of the importing module, and module namespace getters that `vi.spyOn` cannot redefine. User's choice: "New worker fixes both".
- The nuxt benchmark times only the test files that pass on all sides (C, C2, P, N), and reports the full-suite pass/fail per side separately. User's choice: "Files passing on all sides".
