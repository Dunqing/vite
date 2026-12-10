<!--
Draft for rolldown/rolldown, venue-neutral (issue or PR body). Not posted; see README.md.
Suggested title: feat(dev): experimental module runner for server runtimes
-->

Vitest and Vite's module runner fetch a server-side graph one module per request and link it in JavaScript, so a
test file with a large graph pays hundreds of round trips. This adds `rolldown/experimental/module-runner`: a Node
runner that gets a file's whole static graph from a Rolldown dev engine in one pull, with Rolldown resolving,
transforming and linking. The target is Vitest
([vitest-dev/vitest#12149](https://github.com/vitest-dev/vitest/pull/12149) attacks the same cost in JavaScript) and
SSR.

## Design

It builds on the pull protocol (#11944), so the server keeps no state per runner.

- `experimental.devMode: { lazy: true, moduleRunner: true }` renders payloads for a server: externals load through
  the registry, resolved from their importer as in Node, and `import.meta` and `require`/`__filename`/`__dirname`
  belong to each module.
- `ModuleRunner` extends `DevRuntime` and pulls like a page, with its own have-set (`renderPatch`). A file it has no
  module number for goes through a new host-only `DevEngine.renderModuleRunnerEntry(file, query)`. It is never
  reachable from the pull route, and it serves only modules the graph already holds. A computed `import(x)` asks
  `DevEngine.resolveDynamicImport(specifier, importer)`, also host-only.
- Payload source maps resolve, so stack traces map to sources.
- Mocking stays out of Rolldown. Every module goes through `initModule`/`loadExports`, so a subclass can replace any
  of them. `beforeRun(ids)` runs before a payload's modules (for async mock factories), `reset()` re-runs modules, and
  exports are configurable getters so `vi.spyOn` works.

The runner follows Node by default. Three runner options copy Vitest's classic runner, and Vitest turns them on:
`commonJsGlobalsInEsm`, `globalThisAsTopLevelThis`, and `uninitializedExportsAsUndefined` (a TDZ read in an import
cycle gives `undefined`). The last is a temporary shim. Throwing is native ESM and what vitejs/vite#18983 intended.
Vite added its try/catch in vitejs/vite#19959 for Vitest users and planned to revisit it. The plan is to remove Vite's
fallback, then this option.

## Results

Module load per test file, Vitest #12149 with test files imported through the runner, against the classic runner and
#12149's `lazyImports`. Same builds, warm-up plus 5 rotated rounds, and an A/A pair for noise:

| Suite                   | Classic | `lazyImports` | Module runner | Runner − classic, per round       |
| ----------------------- | ------- | ------------- | ------------- | --------------------------------- |
| svelte.dev (8 files)    | 951 ms  | 746 ms        | **392 ms**    | −440 to −609 ms (A/A −126 to +70) |
| nuxt `unit` (306 files) | 194 ms  | **149 ms**    | 161 ms        | −28 to −39 ms (A/A −18 to +8)     |

svelte.dev's wall time falls from 8.5 to 6.3 s. nuxt's small graphs leave wall time unchanged. Data:
[perf/](https://github.com/Dunqing/vite/tree/wip/module-runner-reuse-prototype-data/prototypes/rolldown-module-runner/upstream/perf).

On Vitest's, Vite's and vuejs/core's unit tests, 9 files fail through the runner but pass on classic. None are mocks;
most need Vite's plugin pipeline in bundled dev.

## Limitations and review focus

Known limits:

- the host must write an entry that `import()`s every test file;
- externals are keyed by bare id, so the first importer's resolution wins;
- `import.meta.resolve` uses CommonJS resolution;
- a factory that first runs a top-level-await module does not wait for it.

Not proposed: lazy evaluation (on the branch), which helped nothing on svelte.dev, where 40 of 262 modules qualified.

Please look hardest at the host-only path entry and its gate in the lazy compilation plugin. Design notes:
`internal-docs/module-runner/design.md`. Tests: `packages/rolldown/tests/dev/dev-module-runner.test.ts`. Rust HMR,
lazy and dev-mode tests and the Node suites pass. Code:
[Dunqing/rolldown `feat/dev-module-runner`](https://github.com/Dunqing/rolldown/tree/feat/dev-module-runner).

AI disclosure: written with Claude Code (Claude Opus 5.5; reasoning effort not recorded).
