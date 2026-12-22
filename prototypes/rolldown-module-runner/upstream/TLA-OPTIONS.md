# Waiting for a dependency's top-level await: options

Sizing only, 2026-12-22, on `feat/dev-module-runner` `61f68d34`. Nothing is built or changed in Rolldown. Repro, prototype and
outputs: [tla-options/](tla-options/).

## Summary

- **The gap.** In the module runner a module does not wait for a static dependency whose top-level `await` runs for the first
  time. It reads exports that are not set yet. Native ESM and Vitest's classic runner wait.
- **It is rare in our suites, and no test fails because of it today.** Nine modules import an async module statically, directly or through others: seven in
  svelte.dev, one in nuxt and one in Vitest. The fixtures here fail every time.
- **Recommendation: fix it in the runner (option B), about 2 days.** Before it runs a graph, the runner walks it in dependency
  order and waits for async modules. Generated code and the render cache stay as they are. A prototype matches native ESM in 10 of 12
  cases, against 0 of 12 today, and no test in the suites fails because of it.
- **It is an upstream limit too.** Rolldown main documents it for every pulled payload, so lazy routes in the browser have it.

## 1. What each runner does

`node tla-options/repro.mjs` (no Vitest) and `tla-options/vitest-case/run.sh`.

| Runner                                         | A dependency has top-level `await`                        | Helper calls `vi.doMock` and has other imports              |
| ---------------------------------------------- | --------------------------------------------------------- | ----------------------------------------------------------- |
| Native ESM                                     | waits                                                     | –                                                           |
| Vitest classic                                 | waits                                                     | passes                                                      |
| Vitest #12149 `lazyImports`                    | waits                                                     | passes                                                      |
| Rolldown module runner                         | **does not wait**                                         | **`Cannot access '__vi_import_0__' before initialization`** |
| Rolldown full build (first page load)          | waits                                                     | –                                                           |
| Rolldown pulled payload in a page (lazy route) | does not wait (documented, not run)                       | –                                                           |
| Vite bundled SSR, `rolldown-canary` `833c1f0`  | first load waits, `import()` inside a module does **not** | not run                                                     |

- The `vi.doMock` case is the same problem. Vitest rewrites the other imports of any module that calls its mock API to
  `const __vi_import_0__ = await import(...)`, which makes the helper async.
- In the runner a rejected dependency is also missed: the importer runs, and the error becomes an unhandled rejection.
- Rolldown emits an async factory only for a module's own `await`, on main (`7354b4bb`) as on our branch, and `initModule` does not
  await it. `internal-docs/lazy-compilation/implementation.md` says "We do not keep the order of top-level await in pulled
  payloads", and the playground test `top-level-await.spec.ts` pins the error as a known gap. So it can be raised
  upstream independently of the runner, as a known limit rather than a new bug.

## 2. How common it is

Counted at run time by the prototype. Test files with their own `await` are not affected: the host imports them with `import()`, which
waits.

| Suite              | Async modules that ran | Modules above one (static imports) | Tests that fail because of it |
| ------------------ | ---------------------- | ---------------------------------- | ----------------------------- |
| Vitest `test/unit` | 42                     | 1                                  | 0                             |
| Vite unit          | 1                      | 0                                  | 0                             |
| vuejs/core         | 1                      | 0                                  | 0                             |
| nuxt `unit`        | 94                     | 1                                  | 0                             |
| svelte.dev         | 2                      | 7                                  | 0                             |

- svelte.dev is the realistic case: `site-kit/src/lib/markdown/renderer.ts` has `const snippets = await create_snippet_cache()`
  at the top level. None of the tests above it fails only on the runner.
- Helpers outside test files that use Vitest's mock API: three in all these repositories by a text search (two setup files and one
  fixture). None fails.
- These are test suites of tools and one site. An application that opens a database or loads configuration with top-level `await` would
  hit the gap more often. That is a guess; nothing here measures it.

## 3. Options

### A. Rolldown emits async factories for importers

A module whose static closure has top-level `await` gets an async factory that awaits each dependency.

- **Correctness.** Siblings run one after another, where native ESM overlaps them. In a cycle, two factories would wait for each other, so
  the runtime must also know the cycle.
- **Stale verdict.** This is the problem `lazyEvaluation` had. When a dependency gains or loses `await`, every module above it
  needs a new factory and a new stamp. The current mechanism (`interop_changed`) re-renders direct importers only.
  It would have to follow the whole importer chain, and the verdict must go into `render_inputs`.
- **Payloads without top-level await** stay the same. A graph with none can skip the walk (`tla_module_count`).
- **Pages** get the fix for lazy routes too, but Vite's hot update calls `initModule` synchronously (`bundledDevHmr.ts:628`) and
  would need to await it.
- **Size:** about 200–250 lines of Rust and 60 of runtime JavaScript, plus tests. 5–7 days.

### B. The runner orders the run (recommended)

Factories stay synchronous. Before the first run of a graph, the runner checks whether any module about to run has an async factory. If one does,
it walks the static imports depth first and runs each module once the async modules it imports have settled. When an importer's factory
then calls `initModule(dep)`, the dependency is already done.

- **Stale verdict: avoided.** Nothing is decided ahead of time. The runner looks at the factories it holds at each run,
  so an edit that adds or removes an `await` needs no change to the importers. No cache key, stamp or generated code changes.
- **Siblings, errors, live bindings, concurrent imports:** same as native ESM in the repro.
- **Cycles.** Modules in one cycle run as a unit, as today. An async module outside the cycle is waited for. One inside it is not.
- **`require()`.** The graph rows do not tell `import` from `require()`, and a `require()` must not run early. The rows need a
  marker, a small Rust change. `require()` of an async module returns unfinished exports, as today; Node throws
  `ERR_REQUIRE_ASYNC_MODULE`, and the runner could do the same in a few lines.
- **`import()` from a module's own `await`** keeps today's rule: it does not wait for itself.
- **Reset.** A graph that is waiting when `reset()` runs must stop. The prototype checks this, without a test.
- **Mocks.** The walk must stop at a mocked module, so the runner needs a method that Vitest's subclass overrides.
- **Cost without top-level await:** one check per module about to run, 2–4 µs for nuxt's 47 modules per file.
- **Pages** do not change. The same code could move to the shared runtime later, with the hot-update change from A. Browsers have
  no `AsyncLocalStorage`, which the self-import rule uses.
- **Size:** about 100–130 lines in `module-runner.js`, 25 of Rust for the marker, 10 in the harness, 150–200 of tests. About 2 days.
- **Tests:** the 12 repro cases, an edit that adds and removes an `await`, `reset()` during a wait, a mocked async module, a mock below
  an async module, and a synchronous throw beside an async module.

### C. Vitest keeps static imports for `vi.doMock`

Only `vi.mock` and `vi.hoisted` need the other imports to run late. A module that calls only `vi.doMock`, `vi.doUnmock` or
`vi.importActual` could keep them static, so no `await` appears.

- **Limits.** It fixes only that case. A real top-level `await`, and a helper that calls `vi.mock`, still fail.
- No effect on Rolldown, the render cache or pages. It changes Vitest's transform for every user, so Vitest has to agree.
- **Size:** about 15 lines in `hoistMocks.ts` plus snapshots. Half a day. From reading the code, not tried.

### D. Leave it as a documented limit

No cost. Users see a reference error, or `undefined` with the compatibility option on, that classic Vitest does not give, and an error
in an async dependency is reported away from the import that caused it.

## 4. Recommendation

**Option B**, with high confidence in the approach and medium confidence in the size. It covers both the `vi.doMock` case and
real top-level `await`, and avoids what made `lazyEvaluation` unsound. The gap is rare enough that it does not have to come
before the first Rolldown proposal. Vitest users would meet it as a difference from classic, so it should be done before a Vitest PR.

Prototype check: compatibility suites with the same 10 runner-only files, full nuxt `unit` 326 files passed and 1 skipped, mock
fixture 15 of 15. One Vitest test, `stubbed-process.test.ts`, failed in that run because the prototype's counter
read `process`; it passes with the counter fixed. In svelte.dev 3 tests fail, the same 3 as on classic, `lazyImports` and the current runner.

Unknown:

- An edit that adds or removes an `await`, `reset()` during a wait, and a synchronous throw beside an async module are not tested.
- The page behaviour is from Rolldown's documentation and its test, not from a browser run here.
- The prototype recognises `require()` from the factory's text. The marker in the rows is not written.
- Wall time with option B was not measured.
