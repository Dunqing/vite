<!--
Draft material for vitejs/vite: the user's proposal to make later ("record, and propose to remove this workaround in
the issue later", 2026-12-10). Not posted; venue undecided. Vite's AI policy also asks for the contributor's own words,
so treat this as an outline.
-->

# Vite: remove the `undefined` fallback for uninitialized exports in SSR

## What it is

Vite's SSR transform defines each export as a getter that swallows the TDZ error (`ssrTransform.ts:137-141` on main
`38cc8c97`):

```text
// wrap with try/catch to fallback to `undefined` for backward compat.
`${ssrExportNameKey}(${JSON.stringify(name)}, () => { try { return ${local} } catch {} });\n`
```

So reading an export before its declaration ran, in an import cycle, gives `undefined` where native ESM throws a
`ReferenceError`.

## History

- vitejs/vite#18983 ("fix(ssr): hoist export to handle cyclic import better", merged 2025-03-26) hoisted the export
  getters, so a TDZ read in a cycle threw, as in native ESM.
- That broke Vitest users: vitejs/vite#19929 and vitest-dev/vitest#7902.
- vitejs/vite#19959 ("fix(ssr): handle uninitialized export access as undefined", merged 2025-05-02) added the
  try/catch, because the throwing behavior was "too strict for Vitest users which tends to import arbitrary files as
  first entry", and said: "We'll revisit whether we should remove `try/catch` after investigating that further."

## Proposal

Remove the try/catch, so SSR and Vitest match native ESM, as #18983 intended.

Evidence from running test suites on Rolldown's module runner, which throws by default
(`bench-data/vitest-compat/`):

- The runner's evaluation order is correct; classic Vitest only hides the TDZ (repro:
  `bench-data/vitest-compat/vite-unit/tdz-repro/`, same result as native Node).
- Vite's own unit tests: 31 files hit one cycle, `config.ts` ↔ `build.ts` / `server`
  (`buildEnvironmentOptionsDefaults`, `serverConfigDefaults`). Counted on the earlier protocol, before the runner had
  the fallback option. Breaking that cycle in Vite comes first.
- Across Vitest's, Vite's and vuejs/core's unit tests, TDZ reads in cycles were the cause in 9 files on the first
  error, 33 counting errors hidden behind it.

Steps, in order:

1. Fix Vite's own `config.ts` cycle.
2. Measure the ecosystem impact (the #19929 / vitest#7902 cases) and decide how to ship it: a major, or a deprecation
   warning when a getter catches a TDZ error.
3. Drop the try/catch, then Rolldown's `uninitializedExportsAsUndefined` runner option, which only copies it.
