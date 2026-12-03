# Dev module loading waterfall: one mechanism for server and runner?

2026-12-03. Continues `handoff/module-runner-prefetch.md`. New data is in `bench-data/waterfall-analysis/`; older data paths are given where cited.

## Recommendation

There is no single mechanism that serves the browser and the module runner, and none is needed. Two mechanisms are needed, and each belongs where its information is:

1. **Runner-driven prefetch is the general mechanism for every module-runner consumer** (framework dev SSR, `ssrLoadModule`, workers and remote runners, Vitest). The server sends each module's `staticImports`, and the runner fetches them ahead through its own `fetchModule`. Because the requests go through the runner, they follow everything the server can't see: Vitest's mocks, its externalization and its fs module cache, plus the runner's own evaluated modules.
   - In process it matches server-side pre-transforming: synthetic 0.47–0.49× of main vs 0.44×, svelte.dev 0.64–0.69× vs 0.68–0.77×.
   - In a worker it is the only one that also removes the round-trip chain: warm loads take 0.61× of main, vs 0.91× with pre-transform.
   - It is the only one that helps Vitest (earlier data: −22 to −41 ms load per file, where pre-transform adds +23 to +35 ms).
2. **Server-side `preTransformRequests` stays the browser's mechanism and is a cheap extra for in-process SSR.** The browser can't run a module runner, and it already requests each level in parallel. Pre-transform makes each level's responses ready sooner: 1,000-module page 1.37 s → 1.00 s.

Ship the runner prefetch with one fix to b8094e0. **b8094e0 reintroduces the stale read** (reproduced below). Prototype P1 fixes it at no measured cost.

Proposed order upstream:

1. **Support #24094 now** (pre-transform on by default for SSR and custom environments). It is a one-line change, already open and labelled p3-significant. On svelte.dev it gives 23–32% off the first SSR response. Vitest forces the option off, so it is unaffected. The review should note that the PR also turns it on for custom environments, and that peak RSS rises 1–5%.
2. **Then propose runner prefetch as a complement, not an alternative.** It covers what #24094 can't: worker and remote runners (round trips), and runners whose graph differs from the server's (Vitest). Base it on b8094e0 + P1. Lead with worker, Vitest and remote-runner numbers, since #24094 already covers in-process SSR. Combined with #24094 it neither helps nor hurts in process (synthetic p1pre 0.465 vs mainpre 0.438 and p1 0.486; svelte.dev B+P ≈ either alone, earlier data).
3. **Vitest follow-up after a Vite release:** keep `staticImports` in the fs module cache results. That is the 3-line `patch-vitest-static-imports.mjs`; without it, warm runs get no prefetch. No other Vitest change is needed.

Rejected, with reasons below: batching (measured no gain), pushing deps with the response, server-side pre-transform that learns mocks, and prefetching only inside Vitest.

## Setup

- 4 vCPU cloud container, 15 GB.
- Builds (`rolldown --config rolldown.config.ts`, one worktree each):

  | Name    | Commit  | Description                                             |
  | ------- | ------- | ------------------------------------------------------- |
  | main    | 7ef42b1 | vitejs/vite main                                        |
  | main2   | 7ef42b1 | separate worktree and build (A/A control)               |
  | E       | e06f75a | previous branch head                                    |
  | B (b80) | b8094e0 | current `feat/module-runner-prefetch`                   |
  | P (P1)  | 7dff772 | b8094e0 + fix, `wip/module-runner-prefetch-issue-order` |

  "pre" / MP means `environments.ssr.dev.preTransformRequests: true`.

- Only numbers from the same run are compared. Sides are rotated per round. Ratios are paired per round against main, and the A/A control is reported next to them.

## 1. Where the time goes

| Setup                                         | Transform                                              | Round trips + server per-request work                      | Runner + evaluation                                                                    | Environment setup                   |
| --------------------------------------------- | ------------------------------------------------------ | ---------------------------------------------------------- | -------------------------------------------------------------------------------------- | ----------------------------------- |
| Synthetic in process (1,000 TS modules, main) | cold 1691 ms − warm 134 ms ≈ **1.56 s (92%)**, serial  | warm 134 − local 29 ≈ **105 ms**, 2,745 calls ≈ 38 µs each | **29 ms** (local floor)                                                                | —                                   |
| Synthetic in a worker (main)                  | 1921 − 269 ≈ **1.65 s**                                | 269 − 29 ≈ **240 ms**, ≈ 87 µs per call                    | ≈ 29 ms                                                                                | worker start                        |
| svelte.dev `/` (main, Node 24)                | fetchModule in flight 3.1 s of the 4.0 s cold response | in process, small                                          | re-fetch + re-evaluate + render with transforms cached: **0.54 s**; render alone 17 ms | server ready 1.3 s (deps optimizer) |
| svelte.dev tutorial (main)                    | fetchModule in flight 4.0 s of 5.1 s                   | small                                                      | 0.60 s; render alone 35 ms                                                             | 1.3 s                               |
| Vitest vueuse, warm fs cache                  | 0 (every module from the fs cache)                     | fetch wait 27 ms/file                                      | import 78 ms/file                                                                      | jsdom **614 ms/file**               |
| Vitest vueuse, cold                           | 507 transforms                                         | fetch wait 51 ms/file                                      | import 73 ms/file                                                                      | 553 ms/file                         |
| Vitest nuxt, warm                             | 114 transforms                                         | 34 ms/file                                                 | 127 ms/file                                                                            | 4 ms/file (node); tests 883 ms/file |
| Vitest nuxt, cold                             | 1,260 transforms                                       | 61 ms/file                                                 | 129 ms/file                                                                            | 5 ms/file                           |
| Browser, same 1,000-module graph (Chromium)   | load event 1.37 s with pre-transform off, 1.00 s on    | parallel per level                                         | in the browser                                                                         | —                                   |

How the rows were measured:

- **Synthetic** (`waterfall-analysis/synthetic/syn-summary.md`, medians of 5 rounds):
  - _cold_: a fresh server;
  - _warm_: a fresh runner, transforms cached;
  - _local_: a fresh in-process runner whose transport answers from the warm run's recorded results, so no server work and no round trip.
- **svelte.dev** (`waterfall-analysis/svelte.dev/runs/summary.md`). After the warm requests, the harness clears the runner's evaluated modules and requests again ("rerun"). "fetchModule in flight" is wall time with at least one call open.
- **Vitest** rows are per test file, from `bench-data/vitest-pretransform/README.md` (A side), not re-measured.
- **Browser** row: `waterfall-analysis/browser/`, 3 rounds, medians.

So:

- **In-process SSR:** almost all of a cold load is the transform chain: one module is transformed only after its importer has been evaluated up to that import. Evaluation and round trips are a few percent. Anything that runs transforms in parallel takes the same gain, and the rest is transform CPU.
- **Worker or remote runner:** the same, plus one round trip per import edge (main sends 2,745 fetchModule calls for 1,000 modules, because every edge is re-checked with `cached: true`). That chain is what warm loads pay, and server-side pre-transform can't remove it.
- **Vitest:** per-file environment setup (jsdom ~0.55–0.6 s) and test time dominate wall time. Module loading is 185–236 ms per file: import plus fetch wait, a chain of round trips to the main process, often with no transform at all (warm fs cache).
- **Browser:** already one wave per depth level; pre-transform shortens each wave.

## 2. Why pre-transform matches the prefetch on svelte.dev but hurts Vitest

**svelte.dev (in process).** Both turn a serial transform chain into parallel transforms, and the round trip is a function call. New run, 5 rounds, cold first response vs main (A/A M2/M 0.86–1.18):

| Page, dep cache | MP (pre-transform) | E (e06f75a) | B (b8094e0) | P (P1) |
| --------------- | ------------------ | ----------- | ----------- | ------ |
| `/` fresh       | 0.701              | 0.661       | 0.648       | 0.640  |
| `/` kept        | 0.681              | 0.689       | 0.680       | 0.670  |
| tutorial fresh  | 0.770              | 0.694       | 0.774       | 0.688  |
| tutorial kept   | 0.706              | 0.778       | 0.702       | 0.666  |

- All four are faster than main by more than the A/A spread in 19 or 20 of 20 pairs.
- None of them is established as faster than the others: their ranges overlap, and the spread between them is about the A/A spread.
- All 120 responses were HTTP 200, and identical per page after normalizing SvelteKit's version timestamp.

**Vitest.** Pre-transform follows the _server's_ import graph, while Vitest's runner loads a different one. Vitest 5.1.2 decides three things in the worker or in its own server-side fetch, all after the point where `importAnalysis` fires `warmupRequest`:

- **Mocks:** the worker's transport answers manual and redirect mocks without asking the server (`fetchModule` in `vitest/dist/chunks/index.C7Nn66Gy.js`, `mockedModule: true`).
- **Externalization:** Vitest sets `resolve.noExternal: true` and externalizes by its own rules (`shouldExternalize` in `index.6pLw0FLK.js`). So `importAnalysis` resolves and pre-transforms node_modules files and Node builtins that the runner would externalize. These are vueuse's 40 `Pre-transform error` lines per run (msw and axios importing `node:http` in the client environment).
- **fs module cache:** a cached module is never requested, but when a cache miss is transformed, its imports are pre-transformed anyway. That is nuxt warm: 459 vs 114 transforms.

So the extra transforms (+58% vueuse, +66% nuxt cold) compete for the CPU with the modules the runner is waiting for. Load per file goes up 23–35 ms (`bench-data/vitest-pretransform`).

The runner prefetch issues its requests through Vitest's transport, so it gets the same answers the sequential runner would: transform counts unchanged, no errors.

Vitest already knows this: its vm pools have a mock-aware server prewarm, `prewarmModuleGraph`. It walks the graph from the test files, skips statically mocked ids (`resolveStaticMocks`, setup-file mocks, `__mocks__` redirects) and dynamic-only imports, and runs only while `setupVM` is slow (`prewarmModules`, default off for the node environment). It is Vitest-specific, and it covers static mocks only.

**The ~500 duplicate fetches on the tutorial page.** They are reproduced again: E makes 2,755 calls in some runs (cache hits 938) vs 2,260 in others.

- _Full fetches are 1,719 in every run on every side_, so these are extra `{ cache: true }` checks, not extra transforms.
- Cause: SvelteKit imports layout and page nodes concurrently. In e06f75a, when one import evaluates a module that the other fetched ahead, it can't use those results. It then checks each of that module's imports one by one, which costs more requests than main.
- Synthetic version (`run-conc.mjs`, 3 concurrent imports): main 2,652 calls, E 2,594–3,199, B 1,536–1,607, P 1,545–1,964. Full fetches are 907 in all.
- B and P never show the second mode on svelte.dev: 2,257–2,267 calls, below main's 2,337.

**The +8% RSS.** Fixing the duplicates does not remove the RSS rise, so it isn't caused by them. Peak RSS vs main, tutorial with a kept cache: E +7.1%, B +6.5%, P +6.6%, and MP (pre-transform, no prefetch) +4.9%; A/A −2 to +1.4%. On `/`: MP +1–4%, prefetch sides +2–5%.

The cost comes from running transforms in parallel: more ASTs, source maps and code strings are alive at once. The prefetch adds about 1.5 points over pre-transform, probably because results are held until evaluation reaches them. (Not separately measured; an unlimited prefetch has up to a whole level of results in flight.)

## 3. Candidates

| Candidate                                                         | Gain in process     | Gain in a worker/remote runner                                               | Vitest                                                                                                                       | Correctness / complexity                                                                                                                              | Verdict                                                                |
| ----------------------------------------------------------------- | ------------------- | ---------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------- |
| **Runner prefetch (`staticImports` + fetch ahead)**, b8094e0 + P1 | = pre-transform     | cold 0.45×, warm 0.61×                                                       | −22 to −41 ms/file load, same transforms                                                                                     | evaluation order kept (tests); errors re-fetched and reported at the import; stale read fixed in P1; ~130 lines in `runner.ts`, 1 in `fetchModule.ts` | **Yes**                                                                |
| Server pre-transform for SSR (#24094)                             | = prefetch          | cold 0.44×, warm 0.91× (no round-trip gain)                                  | worse (Vitest forces it off)                                                                                                 | already exists; extra transforms and error logs where the runner's graph differs                                                                      | **Yes**, as the cheap first step                                       |
| Batching (one message for many ids)                               | none (in process)   | none: P1 warm 163 vs 165 ms, cold 774 vs 808; main batched 2203 vs 1885 cold | —                                                                                                                            | coalescing per microtask, harness-level                                                                                                               | **No**: per-message cost isn't the bottleneck                          |
| Push deps with the response                                       | none over prefetch  | saves at most the request message (see batching)                             | the server doesn't know what the worker has: fs cache, evaluated modules, mocks, externals                                   | server needs per-runner state; HMR window same as prefetch; larger payloads                                                                           | **No**                                                                 |
| Runner hints → server pre-transform                               | ≤ prefetch          | worse than prefetch (still a round trip per module later)                    | same as prefetch                                                                                                             | another protocol message                                                                                                                              | **No**: prefetch is the hint plus the answer                           |
| Pre-transform that skips mocked modules                           | —                   | —                                                                            | fixes only the mock part; nuxt warm's +345 transforms and vueuse's builtin errors come from the fs cache and externalization | mocks are runtime, per worker (`vi.doMock`, setup files, factories); Vitest's static version is about 100 lines                                       | **No** for Vite (Vitest already owns this)                             |
| Prefetch only in Vitest, Vite sends `staticImports`               | none for frameworks | none for other remote runners                                                | same as core prefetch                                                                                                        | duplicates the runner logic in Vitest                                                                                                                 | **No**: the logic is runner-generic; Vitest needs only the passthrough |

**Correctness of the runner prefetch:**

- _Evaluation order_: modules are still evaluated in import order. Only fetches move earlier, and the existing tests cover order, circular imports and errors.
- _Errors_: a failed fetch ahead is swallowed; the import fetches the module again and throws at the import.
- _HMR / staleness_: within one import, a module fetched ahead and then edited behaves like a fetch already in flight (as on main).
  - Across imports, b8094e0 is wrong. When a module's importer stays cached on the server (it accepts the change), an import that starts _after_ the edit can read the old module from results another, still running import fetched ahead. `stale-read/stale.mjs` with `KEEP_X=1`: main 2, e06f75a 2, b8094e0 **1**.
  - P1 uses another import's results only if they were fetched after this import started; otherwise it re-checks them with the server in parallel. Result: 2. The new spec test fails on b8094e0 and passes on P1. In-flight fetches are still shared, as on main.
- _Cost of P1_: none measured. Synthetic P1 vs B: cold 0.486 vs 0.472 in process and 0.445 vs 0.398 in a worker, inside the A/A spread. svelte.dev P vs B within noise. Calls stay at or below main in every stagger case. Bundle 72.73 kB (limit 73).

**Bundled dev mode** (`fetchBundledModule`): it returns no `staticImports`, so the prefetch is off and the behavior is unchanged. `warmupRequest` is a no-op there. Chunks come from memory, with no transform chain, so there is little to gain.

## 4. What remains open

- **Vitest numbers for B/P:** Vitest was not re-run with b8094e0 or P1; the Vitest data is for e06f75a. P1 only changes how concurrent imports share results, so it should make no more requests than e06f75a there. Not verified.
- **Remote runners over a real network** (for example workerd through `@cloudflare/vite-plugin`) were not measured. There the round-trip share is larger than in a worker, so the prefetch matters more and #24094 less. This is an inference.
- **Prefetch RSS:** the +1.5 points over pre-transform might drop if results were released as soon as they are taken. Not tried.

## Branches

- `wip/module-runner-prefetch-issue-order` 7dff772: b8094e0 + the stale-read fix and its test.
- Data and scripts for this analysis: `bench-data/waterfall-analysis/` on this branch.
