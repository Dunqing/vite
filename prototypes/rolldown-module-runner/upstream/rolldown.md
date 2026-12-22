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
  reachable from the pull route. If the graph does not hold the file yet, the engine resolves it as an `import()` with
  no importer and scans it, so the host's entry can be empty and test files join the graph on first import. It
  refuses externals, missing files and paths that resolve to another module. A computed `import(x)` asks
  `DevEngine.resolveDynamicImport(specifier, importer)`, also host-only.
- Externals are keyed by the copy each importer gets: one id resolved from two directories that Node maps to two
  copies gets two registry entries (`id` and `<id>\0<dir>`), so a mock or a failure of one copy stays with it.
- Payload source maps resolve, so stack traces map to sources.
- Mocking stays out of Rolldown. Every module goes through `initModule`/`loadExports`, so a subclass can replace any
  of them. `beforeRun(ids)` runs before a payload's modules (for async mock factories), `reset()` re-runs modules, and
  exports are configurable getters so `vi.spyOn` works.

The runner follows Node by default: payloads are strict, so a module's top-level `this` is `undefined`. Two runner
options copy Vitest's classic runner, and Vitest turns them on: `commonJsGlobalsInEsm` and
`uninitializedExportsAsUndefined` (a TDZ read in an import cycle gives `undefined`). The last is a temporary shim.
Throwing is native ESM and what vitejs/vite#18983 intended. Vite added its try/catch in vitejs/vite#19959 for Vitest
users and planned to revisit it. The plan is to remove Vite's fallback, then this option.

## Relation to Vite's module runner

Vite already runs SSR on Rolldown's `DevRuntime` when an environment sets `isBundled: true` (opt-in during `serve`).
On Vite main (`a94217f5`), the server builds `rolldownOptions.input` with `dev()` and serves whole output chunks,
which it runs through Vite's `ssrTransform` (the TODO there points to #8376). A lazy `import()` goes through
`compileEntry` for a client id that each runner registers. Vite's `rolldown-canary` branch (`833c1f0`) has moved lazy
imports and HMR to the pull protocol (`renderPatch`), but still builds the inputs first and serves entries as
transformed chunks. Vite's `ModuleRunner` runs the chunks with a private `DevRuntime` inside.

This runner differs in what a test runner needs:

- A file joins the graph on its first import. Vite's path needs every test file in `input` and a build before the
  first test.
- The first import of a file is one pull of its graph, not a fetch of prebuilt chunks. Like `rolldown-canary`, and
  unlike Vite main, the server keeps no graph state per runner.
- Rolldown renders the payload for a server (externals, `import.meta`, CommonJS globals per module). That is the
  `module-runner` format #8376 asks for.
- Every module goes through `initModule`/`loadExports` of a public class, so a mocker works per module, not per chunk.

The two can converge. Vite's bundled mode could use `devMode.moduleRunner` instead of its post-build `ssrTransform`,
and pull entries with `renderModuleRunnerEntry` instead of fetching chunks (`rolldown-canary` already uses
`renderPatch` for the rest). The standalone runner shows that
these engine APIs are enough. It is not meant to replace Vite's runner.

## Open design question: where the runner lives

The engine API above is the same either way. What's open is where the runner code goes:

- **(a) A standalone runner in Rolldown**, as in this branch. About a third of `module-runner.js` is
  environment-neutral (module hooks, `beforeRun`, `reset()`, TLA waits, configurable exports), a sixth routes pulls
  for a server host, and the rest is Node (`vm`, externals, `import.meta`, CommonJS globals, source maps). Pages are
  untouched and Vite needs no change. The cost is a second runner class beside Vite's, which Vitest wires to Vite's
  interceptor and import.meta itself.
- **(b) The neutral parts in `DevRuntime`, with Vite's `ModuleRunner` as the Node layer.** Vitest stays on Vite's
  runner and gets mocks through it. `DevRuntime` also ships to every bundled-dev page: moving the neutral members
  adds about 0.9 KB gzip to the page runtime (1.5 KB with the host routing), unless they ship in a server-only entry.
  Configurable exports and TLA waits would need to stay off for pages. Vite would pull entries with
  `renderModuleRunnerEntry`, run `devMode.moduleRunner` payloads instead of `ssrTransform`, and let a subclass
  override the runtime it holds.

Feedback from Vite maintainers on (b) would decide whether this runner stays a public entry or becomes a reference
for Vite's.

## Results

Module load per test file, Vitest #12149 with test files imported through the runner, against the classic runner and
#12149's `lazyImports`. Same builds, warm-up plus 5 rotated rounds, and a repeat classic run as a noise check
(Classic Vitest, repeat run − Classic Vitest):

| Suite                   | Classic Vitest | Vitest #12149 `lazyImports` | Rolldown module runner | Runner − classic, per round | Noise check, per round |
| ----------------------- | -------------- | --------------------------- | ---------------------- | --------------------------- | ---------------------- |
| svelte.dev (8 files)    | 1167 ms        | 839 ms                      | **429 ms**             | −617 to −810 ms             | −33 to +26 ms          |
| nuxt `unit` (306 files) | 239 ms         | **183 ms**                  | 208 ms                 | −16 to −47 ms               | −5 to +11 ms           |

On svelte.dev the runner also beats `lazyImports` in every round (−312 to −463 ms/file), and wall time falls from
10.0 s (classic) to 7.1 s. On nuxt the runner is 31 ms/file faster than classic and 25 ms/file slower than
`lazyImports` (+14 to +46 per round). There is no
measured end-to-end gain there: over 12 pairs wall time was 112.3 s against classic's 115.4 s, within the noise (95%
interval −7.3 to +0.9 s), and in the table's rounds it was longer than `lazyImports`' every time (129.6 s against 120.0 s).
About a quarter of the test files run slightly slower, adding up to 19 ms per file over the suite; the main cause found is
that the first stack trace decoded the whole payload's source map (about 10 ms), since mostly fixed on the Vitest side. The main process (Vite server plus the dev engine) peaks 60–80 MB higher.
`lazyImports` is ahead in load on nuxt because the payloads are large to deliver (1156 KB per file, over half of it
source maps, against 74 KB) and because it skips modules and native packages that nothing reads. The engine itself is not
the reason: its time per file is slightly lower than the server time of `lazyImports`. Data:
[perf/rebased-2026-12](https://github.com/Dunqing/vite/tree/wip/module-runner-reuse-prototype-data/prototypes/rolldown-module-runner/upstream/perf/rebased-2026-12),
measured on `dbce81a2`, the branch before an unused option (off in these runs) was removed.

On Vitest's, Vite's and vuejs/core's unit tests, 10 files fail through the runner but pass on classic (measured on
`61f68d34` with top-level `this` left `undefined`). None are mocks; most need Vite's plugin pipeline in bundled dev. One,
Vitest's own `top-level-this.test.ts`, expects classic's `globalThis` as top-level `this`.

## Limitations and review focus

Known limits:

- `import.meta.resolve` uses CommonJS resolution;
- a factory that first runs a top-level-await module does not wait for it;
- a root added on demand, like a computed `import()` target, may stop getting updates after a full rebuild;
- runner subclasses see registry keys, not specifiers, for a second copy of an external.

Not proposed: a `globalThisAsTopLevelThis` option, which stays on the branch and which only one test file needed.

Please look hardest at the host-only path entry (it can now add a file to the graph) and its gate in the lazy
compilation plugin. Design notes: `internal-docs/module-runner/design.md`. Tests: `packages/rolldown/tests/dev/dev-module-runner.test.ts`. Rust HMR,
lazy and dev-mode tests and the Node suites pass. Code:
[Dunqing/rolldown `feat/dev-module-runner`](https://github.com/Dunqing/rolldown/tree/feat/dev-module-runner).

AI disclosure: written with Claude Code (Claude Opus 5.5; reasoning effort not recorded).
