# Vitest #12149 vs the module runner prefetch

PR read at 4e8041b (52 commits on vitest main f7dca92, version 5.2.0-beta.1). Our side: Dunqing/vite `feat/module-runner-prefetch` 435ab59.

## Answer

#12149 removes the one-request-per-import chain, but only behind the opt-in `experimental.lazyImports` flag, and it does it without Vite's runner. With the flag on, our prefetch never runs, so there it is redundant but does not conflict. With the flag off, which is the default and the only mode on Vite 6/7 users' current paths, Vitest's classic runner is unchanged and the prefetch still applies, with the same 6-line passthrough as before. Keep the proposal as it is. It is a Vite change for every module runner user (workerd, Nitro, Astro, SvelteKit SSR), and Vitest is one consumer. Don't fold it into #12149.

## 1. What #12149 changes

- **State:** draft, description "work in progress", no reviews, no milestone. Author: sheremet-va. Spin-off refactor drafts #12164–#12166.
- **Opt-in:** `experimental.lazyImports?: boolean | LazyImportsOptions` (`packages/vitest/src/node/types/config.ts:1061`). `startVitestModuleRunner` picks the new loader only with the flag (`runtime/moduleRunner/startVitestModuleRunner.ts:48`), otherwise `startClassicModuleRunner` (`:53`).
- **Transport:** a new RPC, `fetchModuleGraph` (`types/rpc.ts`, `node/pools/rpc.ts:166`). The server's `ModuleGraphSession` walks the whole static graph from the requested module and returns every module's code, imports, export names, side-effect flags and mock paths in one response (`types/moduleLoader.ts` `LoaderGraph`). Per-worker sessions with acks mean modules that were already sent are not sent again.
- **Worker runner:** `ModuleLoaderRunner` still extends Vite's `ModuleRunner`, but only to get source-mapped stack traces and `close`. Its transport throws "does not fetch modules one by one" (`moduleLoader/runner.ts:36,51`). Linking, evaluation, namespaces, TDZ and CJS interop are Vitest's own code (`moduleLoader/loader.ts`, `instance.ts`, `evaluator.ts`).
- **Lazy evaluation:** side-effect-free modules are evaluated on first use. For side-effect-free packages, only the files that provide the imported names are loaded (`node/moduleLoader/sideEffects.ts`, `transform/purity.ts`).
- **Mocks:** static `vi.mock` targets are resolved on the server and sent as `LoaderReplaced`, and their code is not sent (`session.ts:186`). There is a new `LoaderMocker`.
- **Caching:** the fs module cache stores the loader's `analysis` (`node/cache/fsModuleCache.ts`, `MODULE_ANALYSIS_VERSION = 25`).
- **Pre-warming:** `prewarmModuleGraph` and `fetchWarmModules` already exist on main and are not changed. `dev.preTransformRequests = false` for non-browser environments is already on main (`plugins/runnerTransform.ts:53`) and is kept (`:59` in the PR).

## 2. Does it remove the serial chain?

Yes, when the flag is on. The worker makes one round trip per graph instead of one per import. On the server, each module's imports are resolved with `Promise.all` (`session.ts:201`), and the walk waits on a growing `pending` list (`session.ts:304–307`). That is a breadth-first, fully parallel walk.

Compared with ours:

- **Round trips.** Ours issues up to 64 prefetches over the existing transport (`module-runner/runner.ts:464,725`) and still makes one `fetchModule` call per module. Theirs makes one RPC per graph, so it removes more RPC overhead.
- **Concurrency.** Their server walk has no limit on concurrent fetches. The 3,453-import icon barrel that stalled workerd for us (`module-loading-waterfall.md` §5) would start ~3,500 transforms at once there too. That costs memory (our uncapped prefetch peaked at +54% RSS), but it causes no RPC flood, because the walk is in-process.
- **Scope.** Theirs reimplements ESM linking, so it is Vitest-only. Ours changes nothing about evaluation and applies to every `ModuleRunner` user.

## 3. Our prefetch with #12149 applied

- **Flag on:** the prefetch doesn't apply. `ModuleLoaderRunner.import` goes to `loader.import` and never reaches `ModuleRunner.cachedModule` or `fetchModule`, so `staticImports` is unused. Nothing conflicts. The `prefetch: true` skip of pre-transform (`ssr/fetchModule.ts:113`) is moot in Vitest anyway, since Vitest turns pre-transform off.
- **Flag off (the default):** unchanged from today. `getCachedResult` still rebuilds the result and drops `staticImports` (`node/environments/transformService.ts:722–735`). The fs cache metadata also still lacks the field. The 6-line patch (`bench-data/vitest-prefetch/svelte.dev/vitest-4.1.8-static-imports.diff`) is still needed and still applies in substance. On svelte.dev it cut load from 1,457 to 901 ms per file (−38%, 5/5 rounds beyond A/A).

## 4. Recommendation

Keep the Vite proposal unchanged. For Vitest:

- Offer the 6-line `staticImports` passthrough as a small separate PR for the classic runner. It helps every default user now, and it stays useful if `lazyImports` stays experimental for a while.
- Suggest to the #12149 author:
  - bound the server walk's concurrency (our data: 64 is enough, and unbounded fan-out on large barrels costs RSS);
  - compare with the classic runner plus prefetch on the same suite, so the baseline is not today's serial runner.

The optional svelte.dev run on main vs #12149 was skipped. The harness targets Vitest 4.1 (dist patches), #12149 is 5.2-beta with a new opt-in loader, and porting the harness and building Vitest would exceed the 45-minute budget. So this document makes no measured claim about #12149's speed.

## Follow-up: Rolldown instead of a JavaScript loader

A prototype runs Vitest's node environment as a Vite bundled environment (`isBundled`, Rolldown's dev engine and runtime) on the svelte.dev suite (`bench-data/vitest-rolldown-bundled`). Module load per file: classic 962 ms, runner prefetch 656 ms, bundled 523 ms; both gains are beyond A/A in 5/5 rounds. But the bundled side fails 3 more tests: `import.meta.url` points at the chunk, and `vi.resetModules()` doesn't re-run modules kept in Rolldown's registry. It also needed a Vitest patch (pass `__rolldown_runtime__`), a per-chunk `ssrTransform` cache in Vite (rolldown/rolldown#8376), and hand-written externals. Mocks weren't tested. So Rolldown can supply the analysis and linking #12149 writes by hand, and it is faster here. Per-module `import.meta`, a module-registry reset, and mock hooks in Rolldown's dev runtime are the missing pieces.
