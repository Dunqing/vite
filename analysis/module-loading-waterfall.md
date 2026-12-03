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

1. **Support #24094 now** (pre-transform on by default for SSR and custom environments). It is a one-line change, already open and labelled p3-significant. Across seven real framework apps (section 4) it cuts the first SSR response by 17–32% on five and does nothing measurable on two. It wasted 2 transforms in total (both on SolidStart) and logged no pre-transform errors. Vitest forces the option off, so it is unaffected. The review should note three things:
   - The PR also turns it on for custom environments. That's where the largest absolute gains are (workerd via `@cloudflare/vite-plugin`).
   - Peak RSS rises by up to about 10%.
   - Framework-specific side effects: Astro starts up 13% slower; SolidStart transforms 2 client-only modules.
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

## 4. Real framework apps: pre-transform on by default (#24094)

Each app ran with its own installed Vite (8.0.8–8.4.0). `on` sets `server.preTransformRequests: true` through a wrapper config, which is the fallback for every environment without its own setting, as #24094 makes the default.

Method:

- sides off / off2 (A/A control) / on, rotated over 5 rounds after a discarded warm-up;
- a fresh dev server per sample, dependencies already optimized;
- cold = the first request to the page;
- peak RSS summed over the dev server's process tree, workerd included.

svelte.dev is from section 2. tanstack.com, react-router-website and solid-docs were measured in separate sessions with the same harness.

| App (commit)                                      | Framework, where server code runs                | Server-side transforms | Cold first response, on/off (median, range)                                 | Beyond A/A spread | Server ready, on/off   | Peak RSS, on/off                      |
| ------------------------------------------------- | ------------------------------------------------ | ---------------------- | --------------------------------------------------------------------------- | ----------------- | ---------------------- | ------------------------------------- |
| TanStack/tanstack.com (668a8e5)                   | TanStack Start 1.168.60, workerd                 | ~2,600 per page        | `/` **0.795** (0.742–0.819), 29.9 → 24.1 s; `/blog` **0.812** (0.775–0.855) | 5/5, 5/5          | 0.89, 0.92             | 1.00, 0.98 (~3.3 GiB)                 |
| cloudflare-workers-nextjs-saas-template (c2d247d) | vinext 1.4.6, workerd                            | rsc 3,975 + ssr 4,083  | `/` **0.715** (0.647–0.865), 22.1 → 17.3 s                                  | 5/5               | ~0.75                  | 1.075 (1.04–1.10)                     |
| sveltejs/svelte.dev (7fb7bc77)                    | SvelteKit 3.4, in process                        | 1,614 / 1,719          | **0.68–0.77** over 4 page/cache cases                                       | 19 of 20          | no change              | 1.01–1.05                             |
| solidjs/solid-docs (6c3aad6)                      | SolidStart 2.0.0 + Nitro 3 beta                  | 242 (+2 on)            | `/` **0.738** (0.670–0.759); `/concepts/signals` **0.761** (0.741–0.817)    | 5/5, 5/5          | 1.04, 1.02             | 1.02, 1.03                            |
| withastro/docs (42e4d7f)                          | Astro 7.4.2, in process                          | ssr ~710 + astro 138   | **0.832** (0.746–0.859) and **0.831** (0.755–0.840)                         | 5/5, 5/5          | **1.13** (3.1 → 3.5 s) | 1.03–1.07 median, one round 1.43–1.47 |
| elk-zone/elk (dd8bd81)                            | Nuxt 4.7.0, forked server with Nuxt's own runner | ~785                   | 0.980 (0.843–1.053) and 0.877 (0.780–1.078)                                 | 2/5, 3/5          | 1.00, 0.99             | 0.84, 0.86                            |
| remix-run/react-router-website (8186f93)          | React Router 8.5.0, in process                   | ~70                    | 0.914 (0.791–1.317) and 0.939 (0.891–0.978)                                 | 2/5, 1/5          | 0.99, 0.92             | 0.98, 1.05                            |

What the table shows:

- **The gain scales with the server-side graph and the cost of a round trip.** The two workerd apps have the most modules and every import is a real round trip, so they save the most per load: 5–6 s. In-process apps of ~800–1,700 modules gain 17–32%. A 70-module app gains nothing measurable.
- **No waste where the runner is Vite's.** Transform counts are identical on and off in six of seven apps, and no app logged a "Pre-transform error" line.
  - The exception is SolidStart: 244 vs 242 SSR transforms. The extra two are `@solidjs/start` client-only modules (`client/mount.js`, `client/StartClient.jsx`) that its SSR `?assets` manifest module imports.
- **Nuxt shows no clear gain** (elk; nuxt.com not measured). Its server code runs in a forked process whose loader doesn't go through Vite's `fetchModule` (no calls were counted). That loader may already avoid the waterfall, which is an inference. Its peak RSS was 14–16% _lower_ with the option on, unexplained.
- **SolidStart's gain is all in startup.** Nitro imports the SSR entry, which imports every route, right after the server is ready. Requests that arrive first wait for it: Nitro retries with backoff, then answers 500 "Vite environment ssr is unavailable". So:
  - the cold times are quantized by Nitro's 100–1,600 ms backoff, and 0.74× is right in direction but not precise;
  - with a 10 s idle before the first request (entry already loaded) there is no gain: 1.116 and 0.990, beyond A/A in 0/5 and 1/5.
- **Astro starts up to 13% slower** (3.1 → 3.5 s in the 5-round run; A/A 1.005 and 1.070). The work moves into startup rather than being added. Traced (`bench-data/framework-pretransform/astro/trace/`, 3 rounds):
  - Astro loads its server-app entry at startup. With the option on, each module transformed then also pre-transforms its imports.
  - So 334 SSR modules are transformed before "ready" instead of 79–85. Of the extra 255, 248 are in `astro/dist` and 7 in `@astrojs/internal-helpers`: Astro's own runtime, which the first request needs anyway. The total stays at 716.
  - The pre-transforms are fire-and-forget and finish 0.3–0.7 s before "ready", so Astro doesn't wait on them. They do compete for the same thread with the startup work it does wait on. That is an inference from the timing.
  - The slowdown is small and noisy. In the traced check, round 1's off side became ready in 24 s, an outlier, which leaves 2 clean pairs: off 3.25 / 2.71 s vs on 3.00 / 3.00 s.
  - Net: launch to first page goes from about 8.3 s (3.1 + 5.2) to 7.7 s (3.5 + 4.2).
  - On tanstack.com (0.89–0.92) and the vinext template (~0.75), "ready" gets _faster_. There, startup itself loads the server entry's import graph, so it gains from the parallel transforms. Whether startup slows or speeds up depends on whether it waits on the graph that pre-transform speeds up.
- **No app turns it on today.** None of the measured apps sets `preTransformRequests`. Neither do the frameworks (SvelteKit, Nuxt, Nitro, Astro, React Router, TanStack Start, SolidStart, Qwik, Analog, Vike, Waku, vinext, `@cloudflare/vite-plugin`, `@vitejs/plugin-rsc`, RedwoodSDK, Hono's dev server; checked at their default branches on 2026-12-03). React Router sets it to `false` only on two helper servers.
- **Local workarounds, none of which changes what is measured:**
  - SaaS template: `CLOUDFLARE_VITE_FORCE_LOCAL=true`; `/en/docs` is a redirect, so only `/` counts.
  - elk: `unocss` and `@unocss/preset-mini` 66.5.2 added, as they weren't hoisted under pnpm 12.
  - react-router-website: an opt-in patch stubs its GitHub/npm stats fetches.
  - solid-docs: retry on Nitro's 500 until the first real response.

Data, scripts and per-app notes: `bench-data/framework-pretransform/` (one directory per app, README).

## 5. What remains open

- **Vitest numbers for B/P:** Vitest was not re-run with b8094e0 or P1; the Vitest data is for e06f75a. P1 only changes how concurrent imports share results, so it should make no more requests than e06f75a there. Not verified.
- **Runner prefetch in workerd:** the round-trip share there is large, and #24094 alone already gives 0.72–0.80× (section 4). Not measured:
  - whether `@cloudflare/vite-plugin`'s runner gets the prefetch (it builds its own runner in workerd);
  - how much the prefetch adds on top of #24094.
- **Nuxt:** why it gains nothing, and why its RSS drops. Larger Nuxt apps (nuxt.com) were not measured.
- **Prefetch RSS:** the +1.5 points over pre-transform might drop if results were released as soon as they are taken. Not tried.

## Branches

- `wip/module-runner-prefetch-issue-order` 7dff772: b8094e0 + the stale-read fix and its test.
- Data and scripts for this analysis: `bench-data/waterfall-analysis/` and `bench-data/framework-pretransform/` on this branch.
- `wip/framework-pretransform-tanstack` c9f44c9, `wip/framework-pretransform-react-router` 4205b7b and `wip/framework-pretransform-solid` 7990a25 are the per-app sessions' branches; their data is cherry-picked here.
