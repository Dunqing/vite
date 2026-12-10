<!--
Draft for rolldown/rolldown. Not posted. Venue (PR stack vs issue first) is the user's call; see README.md.
Title: feat(dev): experimental module runner for server runtimes
-->

Vitest and Vite's module runner load a server-side graph one module per request and link it in JavaScript. On a
Vitest suite that means hundreds of round trips per test file, each going through the Vite plugin pipeline. This adds
`rolldown/experimental/module-runner`: a runner for Node that loads a whole graph from a Rolldown dev engine in one
pull, with Rolldown doing resolution, transforms and linking. It is aimed at Vitest
([vitest-dev/vitest#12149](https://github.com/vitest-dev/vitest/pull/12149) solves the same problem in JavaScript) and
at SSR.

## How it works

It builds on the pull protocol from #11944; the server keeps no state per runner.

- `experimental.devMode: { lazy: true, moduleRunner: true }` renders payloads for a server runtime instead of a
  browser. Externals load through the runtime registry (`loadExternal(id, importer)`, resolved from the importer as
  Node does), `import.meta` and `require`/`__filename`/`__dirname` belong to each module, and payloads run in strict
  mode.
- `ModuleRunner` extends `DevRuntime` and pulls like a page: each request carries the runner's have-set and the
  engine answers with what it lacks. `runner.import(file)` gets the file and its whole static graph in one payload.
- A runner has no module numbers at first, so the first pull of a file goes through a new host-only method,
  `DevEngine.renderModuleRunnerEntry(file, query)`. It takes an absolute path, so it is not reachable from the pull
  route, it needs `moduleRunner`, and it accepts only a module the graph already holds. Later pulls are plain
  `renderPatch(query)`. `DevEngine` has both methods, so the engine itself is the runner's transport.
- `import(x)` with a computed specifier asks the host (`DevEngine.resolveDynamicImport(specifier, importer)`, also
  host-only), which resolves it from the importer as the build would.
- Payloads run as `<outDir>/__rolldown_hmr_patch.js?n=<nonce>`, so the maps the engine already prepares resolve;
  `getSourceMap(file)` feeds a stack-trace mapper such as Vite's.

Mocking stays out of Rolldown. Every module, external or bundled, goes through `initModule`/`loadExports`, so a
subclass can replace any of them; `beforeRun(ids)` is awaited before a payload's modules run (for async mock
factories), `reset()` re-runs bundled modules from the factories held, and exports are configurable getters so
`vi.spyOn` can redefine them, as with Vite's SSR transform.

## Options

The runner follows Node by default. Three options copy Vite's SSR transform and Vitest's classic runner where they
differ from Node; Vitest turns all three on:

- `commonJsGlobalsInEsm`: ES modules get `require`, `__filename` and `__dirname`.
- `uninitializedExportsAsUndefined`: reading an export before its declaration ran (an import cycle) gives `undefined`
  instead of a `ReferenceError`, as Vite's export getters do. This one is a temporary compatibility shim: the default
  (throwing) is native ESM and what vitejs/vite#18983 intended; Vite added its try/catch in vitejs/vite#19959 for
  Vitest users and said it would revisit removing it. The plan is to remove Vite's fallback, then this option.
- `globalThisAsTopLevelThis`: top-level `this` is `globalThis`, not `undefined`.

The factory text is the same either way; the runner decides at run time.

## Results

Module load per test file (setup + collect), Vitest #12149 build with a patch that imports test files through the
runner, against Vitest's classic runner and #12149's `lazyImports` loader. Same machine and builds for every side;
warm-up plus 5 rotated rounds; an A/A pair (classic against itself) gives the noise.

| Suite                   | Classic | `lazyImports` | Module runner | Module runner vs classic, per round |
| ----------------------- | ------- | ------------- | ------------- | ----------------------------------- |
| svelte.dev (8 files)    | 951 ms  | 746 ms        | **392 ms**    | −440 to −609 ms (A/A −126 to +70)   |
| nuxt `unit` (306 files) | 194 ms  | **149 ms**    | 161 ms        | −28 to −39 ms (A/A −18 to +8)       |

On svelte.dev, wall time falls from 8.5 to 6.3 s. On nuxt, whose test files load small graphs, wall time does not
change beyond noise, and `lazyImports` is slightly ahead of the runner (not settled). Test results are identical on
every side. Data and setup:
[perf/](https://github.com/Dunqing/vite/tree/wip/module-runner-reuse-prototype-data/prototypes/rolldown-module-runner/upstream/perf).

Compatibility, on Vitest's own unit tests, Vite's unit tests and vuejs/core, with Vitest running test files through
the runner: 9 test files fail that pass on Vitest's classic runner (down from 97 before the compatibility work), and
none of them are mocks:

- 5 need Vite's plugin pipeline on the bundled-dev side (`__DEFINES__`, `?url`, `@vite/client`, workers);
- 3 are CommonJS interop cases that probe classic-runner internals;
- 1 snapshots `Function#toString` and sees the factory's extra indentation.

## Limitations

- The host must write an entry that `import()`s every file the runner will import, because the engine only serves
  modules its graph holds.
- Externals are keyed by bare id, so the first importer's resolution wins for all importers.
- `import.meta.resolve` uses CommonJS resolution unless the host overrides `createImportMeta`.
- A factory that runs a module with top-level await for the first time does not wait for it.
- Function source text is indented two levels deeper than with the plain transform.

## Not included

- Lazy evaluation of side-effect-free modules (`devMode.lazyEvaluation`, on the branch): on svelte.dev's Vitest suite
  only 40 of 262 modules qualified and load time did not change measurably (measured on the series before the
  pull-protocol port).

## Review focus

- The host-only path entry (`renderModuleRunnerEntry`, `resolveDynamicImport`) and its gate: only modules the graph
  holds, or a proxy that `resolveDynamicImport` handed out.

Design notes: `internal-docs/module-runner/design.md`. Tests: `packages/rolldown/tests/dev/dev-module-runner.test.ts`
(one payload per graph, externals, `import.meta`, `reset()`, a mocking subclass, edits through forwarded pushes, the
entry gate, TLA). Rust HMR, lazy and dev-mode tests, and the Node suites pass.

Code: [Dunqing/rolldown `feat/dev-module-runner`](https://github.com/Dunqing/rolldown/tree/feat/dev-module-runner), 13
commits on main.

AI disclosure: written with Claude Code (Claude Opus 5.5; reasoning effort not recorded).
