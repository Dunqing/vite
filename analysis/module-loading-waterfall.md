# Dev module loading waterfall: one mechanism for server and runner?

2026-12-03. Continues `handoff/module-runner-prefetch.md`. New data is in `bench-data/waterfall-analysis/`; older data paths are given where cited.

## Recommendation

There is no single mechanism that serves the browser and the module runner, and none is needed. Two mechanisms are needed, and each belongs where its information is:

1. **Runner-driven prefetch is the general mechanism for every module-runner consumer** (framework dev SSR, `ssrLoadModule`, workers and remote runners, Vitest). The server sends each module's `staticImports`, and the runner fetches them ahead through its own `fetchModule`. Because the requests go through the runner, they follow everything the server can't see: Vitest's mocks, its externalization and its fs module cache, plus the runner's own evaluated modules.
   - In process it matches server-side pre-transforming: synthetic 0.47–0.49× of main vs 0.44×, svelte.dev 0.64–0.69× vs 0.68–0.77×.
   - In a worker it is the only one that also removes the round-trip chain: warm loads take 0.61× of main, vs 0.91× with pre-transform.
   - It is the only one that helps Vitest (earlier data: −22 to −41 ms load per file, where pre-transform adds +23 to +35 ms). On six real Vitest 4.1 suites (section 5) it cut wall time by 7–17% on four (cache off) and did nothing measurable on two.
   - On real framework apps (section 5) it matches or beats pre-transform: 0.64–0.84× of main on the first SSR load where either helps, and clearly ahead in workerd (tanstack.com 0.77× vs 0.95×).
2. **Server-side `preTransformRequests` stays the browser's mechanism and is a cheap extra for in-process SSR.** The browser can't run a module runner, and it already requests each level in parallel. Pre-transform makes each level's responses ready sooner: 1,000-module page 1.37 s → 1.00 s.

Ship the runner prefetch with one fix to b8094e0. **b8094e0 reintroduces the stale read** (reproduced below). Prototype P1 fixes it at no measured cost.

Proposed order upstream:

1. **Support #24094 now** (pre-transform on by default for SSR and custom environments). It is a one-line change, already open and labelled p3-significant. Across seven real framework apps (section 4) it cuts the first SSR response by 17–32% on five and does nothing measurable on two. It wasted 2 transforms in total (both on SolidStart) and logged no pre-transform errors. Vitest forces the option off, so it is unaffected. The review should note three things:
   - The PR also turns it on for custom environments. That's where the largest absolute gains are (workerd via `@cloudflare/vite-plugin`).
   - Peak RSS rises by up to about 10%.
   - Framework-specific side effects: Astro starts up 13% slower; SolidStart transforms 2 client-only modules.
2. **Then propose runner prefetch as a complement, not an alternative.** The two problems it showed on the vinext template are explained and fixed (section 5, "Stall and memory"):
   - **Stall when combined with pre-transform** (89–165 s instead of 25–28 s): one module with 3,453 static imports made P1 send ~3,500 fetches at once, and workerd's service binding to the dev server delivered them in waves and dropped 480. Capping fetches ahead at 64 removes it: capped prefetch + pre-transform is 0.67× of main.
   - **Memory** (+35–54% peak RSS): short-lived transform garbage in Node and ~3,500 in-flight requests in workerd, not retained results. The same cap brings it to +17%.

   It covers what #24094 can't: worker and remote runners (round trips), and runners whose graph differs from the server's (Vitest). Base it on 435ab59 (b8094e0 + P1 + the cap + skipping pre-transform for environments whose runner prefetches). Lead with the workerd and Vitest numbers. In process it adds nothing on top of #24094 (synthetic p1pre 0.465 vs mainpre 0.438 and p1 0.486; Astro, solid-docs and svelte.dev: either alone ≈ both).

3. **Vitest follow-up after a Vite release:** pass `staticImports` through.
   - Vitest 4.1 drops it on its tmp-copy path (`getCachedResult`, used by the forks pool) and in the fs module cache metadata.
   - The fix is 6 one-line additions in Vitest's main process (`bench-data/vitest-prefetch/*/scripts/`). Without them the prefetch never runs on those paths.
   - Vitest 5.1 needs the equivalent 3-line `patch-vitest-static-imports.mjs`.
   - No other Vitest change is needed.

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

## 5. Real framework apps and Vitest suites: runner prefetch (P1)

Same apps as section 4, one session per app and suite.

Each app is linked to two Vite builds:

- **M**: main 7ef42b1 (Vite 8.4.1). M2 is a second worktree and build of the same commit, the A/A control.
- **P**: P1 7dff772 (main + b8094e0 + the stale-read fix).

Dev-server sides add pre-transform: **MP** (main + pre-transform) and **PP** (P1 + pre-transform). Warm-up round 0, then 5 rotated rounds. Ratios are vs M, median (min–max), with the number of rounds faster than M by more than that round's |M2/M − 1|.

Two setup issues affect every app that links different builds, and are handled in every run below:

- **One dependency-optimizer cache per build.** With a shared cache, switching the linked build made Vite re-optimize dependencies on the next sample (24/30 samples on React Router, 24/60 on solid-docs, every first sample on tanstack.com), adding work and ~180 MiB. Those first runs are kept separately as `results-shared-cache*.jsonl` and not used.
- **workerd runner.** `@cloudflare/vite-plugin` loads its own single-file copy of Vite's runner into workerd. A build's raw `dist/node/module-runner.js` imports `rolldown/experimental/runtime`, which workerd can't resolve, for M and P alike. Each side's runner is re-bundled with `rolldown dist/node/module-runner.js --format esm --platform neutral`, as the plugin does with its own copy. The M and M2 bundles are byte-identical.

### Dev server: first SSR response

| App (server code)         | Page (M)                       | MP                      | P                           | PP                             | P: ready / peak RSS |
| ------------------------- | ------------------------------ | ----------------------- | --------------------------- | ------------------------------ | ------------------- |
| tanstack.com (workerd)    | `/` (22.9 s)                   | 0.946 (0.800–0.998) 2/5 | **0.774** (0.737–0.916) 5/5 | 0.854 (0.681–0.932) 5/5        | 0.94 / 1.08         |
|                           | `/blog` (23.2 s)               | 0.874 (0.722–0.905) 4/5 | **0.794** (0.695–0.917) 5/5 | 0.786 (0.760–0.836) 5/5        | 0.93 / 1.08         |
| vinext template (workerd) | `/` (33.1 s)                   | 0.826 (0.778–0.875) 5/5 | **0.778** (0.732–0.803) 5/5 | **4.231 (2.640–4.655): stall** | 0.73 / **1.54**     |
|                           | `/docs/authentication` (5.7 s) | 0.948 (0.805–1.085) 1/5 | **0.843** (0.792–0.889) 5/5 | 0.807 (0.774–0.881) 5/5        | 0.73 / **1.35**     |
| withastro/docs            | `/en/getting-started/` (7.0 s) | 0.827 (0.767–0.829) 5/5 | 0.812 (0.783–0.814) 5/5     | 0.809 (0.768–0.859) 5/5        | 1.03 / 1.01         |
|                           | config reference (7.5 s)       | 0.816 (0.797–0.845) 5/5 | 0.838 (0.778–0.867) 5/5     | 0.835 (0.788–0.858) 5/5        | 0.99 / 0.95         |
| solid-docs (Nitro worker) | `/` (6.0 s)                    | 0.668 (0.603–0.812) 5/5 | 0.641 (0.589–0.693) 5/5     | 0.666 (0.555–0.698) 5/5        | 0.97 / 1.02         |
|                           | `/concepts/signals` (6.3 s)    | 0.741 (0.611–0.853) 5/5 | 0.711 (0.588–0.736) 5/5     | 0.706 (0.634–0.815) 5/5        | 1.05 / 0.99         |
| react-router-website      | `/` (0.7 s)                    | 1.004 0/5               | 0.899 (0.697–1.224) 2/5     | 1.256 0/5                      | 1.04 / 1.03         |
|                           | `/local/home` (1.5 s)          | 0.935 3/5               | 0.801 (0.640–1.204) 4/5     | 0.945 2/5                      | 0.88 / 1.00         |

Not run: elk (Nuxt), whose server code doesn't go through Vite's runner (0 `fetchModule` calls), so the prefetch can't apply; svelte.dev, already measured in section 2 (B/P 0.64–0.77 vs MP 0.68–0.77).

- **Prefetch alone matches or beats pre-transform alone on every app.** It is clearly ahead in workerd, where every import is a round trip: tanstack.com 0.77 vs 0.95 and 0.79 vs 0.87; vinext 0.84 vs 0.95 on the docs page. In process (Astro, solid-docs, svelte.dev) the two are within each other's range.
- **Combining them adds nothing measurable anywhere.** PP/P is 0.98–1.02 on tanstack.com, and PP/MP is 0.98–1.04 on Astro and 0.95–0.99 on solid-docs.
  - **On the vinext template's `/` the combination stalls:** 89–165 s in all 6 samples, against 25–28 s for P and 26–29 s for MP.
  - CPU sampling of one stalled sample: Vite and workerd are busy until ~45 s, then near idle (0–7%) until ~124 s.
  - No error or timeout is logged, and the response is a normal 200.
  - It appears only with both on, and only on the large page (~4,100 SSR transforms). Explained and fixed below.
- **No wasted work from the prefetch.** P transforms exactly what M does on every app. It makes 4–20% fewer `fetchModule` calls (the hand-off replaces `cached: true` checks); e.g. Astro −9% ssr, −20% astro.
- **Startup:** P's "ready" is 0.93–1.05× of M everywhere, and 0.73 on vinext (the server entry's graph loads faster). On Astro it is smaller than MP's (1.03/0.99 vs 1.06).
- **Memory:** P's peak RSS is within −5% to +8% of M on every app but one. On the vinext template it is +54% on `/` (M 2.1 GiB) and +35% on the docs page, against MP's +30% and +16%. Explained and fixed below.
- **solid-docs:** after a 10 s idle (server entry already loaded) no side helps: P 1.24 and 0.96, beyond A/A in 1/5. As with pre-transform, the whole gain there is in loading the entry.
- **Different from section 4's runs:** MP's gains are smaller here than in section 4 (tanstack.com 0.87–0.95 vs 0.80; vinext 0.83 vs 0.72). There, M was each app's own installed Vite with the plugin's shipped runner; here it is 7ef42b1 with a re-bundled runner, and M is faster (tanstack.com 22.9 s vs 29.9 s). Compare ratios only within one run.

### Stall and memory on the vinext template: cause and fix

Investigated in a separate session; write-up and data in `bench-data/framework-prefetch/vinext/investigation/`.

**Stall.**

- `@icons-pack/react-simple-icons/index.mjs` has 3,453 static imports. P1 fetches all of them ahead at once, so ~3,500 `fetchModule` calls are in flight together on the plugin's workerd → Node service binding (measured by instrumenting the plugin's invoke inside workerd).
- With pre-transform on, Vite answers each one in ~0 ms (median 0, max 9 ms), but the calls reach Vite in waves: 1,635, 1,020, 519 and 279 icon fetches, with 3–88 s gaps. 480 attempts fail after ~157 s with "Network connection lost" and never reach Vite; the plugin's retries succeed.
- During the gaps Vite has nothing pending (0 `fetchModule` in flight, 0 pending requests, no dependency re-optimization), and Vite and workerd are at ~0% CPU.
- Without pre-transform the same ~3,500 calls all reach Vite within 2 s and take ~6 s each (transformed on demand), with no errors. Pre-transform makes the answers instant, which is what floods the binding.
- So the trigger is P1's unbounded number of fetches ahead, and the requests are lost in workerd/Miniflare's service-binding path (or the plugin's use of it) under that load. That last part is medium confidence: a Miniflare-only reproduction (3,500 concurrent binding fetches from a worker or Durable Object, instant or 6 s answers, 4 KB or 40 KB) finishes in 2–10 s with no errors, so the app's setup adds something not isolated (Durable Object callback over RPC, proxy worker, HMR socket). It is not in Vite's pre-transform or dependency optimizer.

**Memory.**

- Node: the growth is all JS heap; external and array-buffer memory stay flat. Live heap after a forced GC is 550–560 MiB on every side; pre-GC peaks are M 562, MP 782, P 886 and capped P 587 MiB. It is short-lived garbage from thousands of concurrent transforms (P had up to 3,526 in flight), not results the prefetch keeps. Pre-transform does the same (MP).
- workerd: P's extra ~300 MiB matches ~3,500 requests and results in flight (inferred, not measured inside the isolate).

**Fix** (de78182, part of 435ab59): at most 64 fetches ahead at once, in a FIFO queue. A queued fetch that evaluation reaches starts at once, and one whose load already settled is skipped. Modules are still evaluated in import order. A new test (at most 64 of 200 loading at once) fails on 7dff772 and passes with the fix.

`/` on the vinext template, warm-up + 3 rounds, all 200 and no re-optimization, one run (no A/A side; the earlier A/A on `/` was 0.94–1.05). F is P1 + the cap (de78182), FP adds pre-transform:

| Side | Cold median          | vs M  | Peak RSS vs M | Node / workerd peak (MiB) |
| ---- | -------------------- | ----- | ------------- | ------------------------- |
| M    | 39.5 s               | 1     | 1             | 1,198 / 887               |
| MP   | 30.3 s               | 0.842 | 1.301         | 1,783 / 911               |
| P    | 27.6 s               | 0.707 | 1.543         | 2,033 / 1,188             |
| PP   | 106.7 s (96.4–181.2) | 2.851 | 1.422         |                           |
| F    | 25.6 s               | 0.695 | 1.170         | 1,484 / 934               |
| FP   | 23.1 s (22.5–27.1)   | 0.666 | 1.314         |                           |

FP/PP 0.234 (0.128–0.254), FP/MP 0.742 (0.684–1.015), F/P 0.928 (0.829–1.018). On svelte.dev, whose `content.ts` has 1,244 static imports, the capped final commit is still 0.72× of main (below).

**Final commit 435ab59** squashes b8094e0, the stale-read fix, the cap, and one more change: the runner sends `prefetch: true` with `fetchModule`, and an environment that receives it stops pre-transforming, since its runner already requests those imports. Browser requests and runners without the flag keep pre-transform. On svelte.dev, cold `/`, 5 rotated rounds (`bench-data/waterfall-svelte.dev/runs4/`): main 4.06 s (3.78–4.63), 435ab59 2.92 s (2.70–3.83), 435ab59 with `preTransformRequests: true` set explicitly 3.14 s (2.94–3.26); all 1,614 modules evaluated on every side.

Confirmation runs of 435ab59 (cold first response, rotated, warm-up + 5 rounds; "+ PT" sets `preTransformRequests: true` explicitly for the server environments):

| App, page            | M      | 435ab59 vs M            | 435ab59 + PT vs M       | Peak RSS vs M (435ab59, + PT) |
| -------------------- | ------ | ----------------------- | ----------------------- | ----------------------------- |
| tanstack.com `/`     | 23.2 s | 0.811 (0.751–0.874) 5/5 | 0.813 (0.760–0.896) 5/5 | 1.00, 1.01                    |
| tanstack.com `/blog` | 23.7 s | 0.790 (0.698–0.841) 5/5 | 0.788 (0.763–0.896) 5/5 | 1.03, 1.04                    |
| vinext template `/`  | 34.3 s | 0.701 (0.624–0.758)     | 0.690 (0.649–0.711)     | 1.17, 1.19                    |

- No stall and no lost requests: 0 "Network connection lost" and 0 failed invokes in 18 vinext samples. All responses 200 with the same bytes, transforms identical to M, no re-optimization.
- The pre-transform skip works through `@cloudflare/vite-plugin`'s transport: every server environment reports `_runnerPrefetches` true, so explicitly enabling pre-transform adds no transforms and no measurable change (+ PT / 435ab59: 1.02 and 1.09 on tanstack.com, 1.01 on vinext). The browser environment keeps pre-transform.
- tanstack.com peak RSS is now within the A/A spread (P1 was 1.08).
- The vinext run has no A/A side; the earlier A/A on `/` was 0.94–1.05.
- Cost of the cap on svelte.dev (one 1,244-import module), same run, 5 rounds, no A/A side: main 3.72 s, 7dff772 2.76 s, 435ab59 2.97 s (medians); per-round ratio vs main 7dff772 0.743 (0.561–1.004), 435ab59 0.865 (0.596–0.889). 435ab59 was slower than 7dff772 in 4 of 5 rounds (median +6%, range −14% to +20%). Not established without a noise control; a few percent is possible on pages with very wide modules (`bench-data/waterfall-svelte.dev/runs5/`).

Data: `bench-data/framework-prefetch/{tanstack,vinext}/final/` (from `wip/framework-prefetch-tanstack` 30917c3 and `-vinext` 828d5bb).

### Vitest: whole suite

Sides: A (main), A2 (main, A/A control), B (P1, plus the passthrough patch where needed).

- **Cache off** = the project's default.
- **Cache on** = `--experimental.fsModuleCache` with a cache directory per side.
- Per-file phases come from `phase.mjs`. Vitest 4.1 has no fetch timing, so every side gets the same measurement-only patch (wall time with a fetch in flight). Fetch-wait numbers compare within one run, not with the Vitest 5.1 data.

| Suite (Vitest, files)                              | Wall, cache off: A / A2 / B | B − A                              | Load per file, B − A                   | Wall, cache on: B − A                       |
| -------------------------------------------------- | --------------------------- | ---------------------------------- | -------------------------------------- | ------------------------------------------- |
| vinext template, integration (4.1.12, 57, workerd) | 91.0 / 88.9 / 75.3 s        | **−15.7 s (−17%)**, 5/5            | −737 ms, 5/5                           | −11.9 s, 4/5                                |
| svelte.dev (4.1.8, 10)                             | 12.02 / 11.99 / 10.12 s     | **−1.91 s (−16%)**, 5/5 beyond A/A | −556 ms, 5/5                           | −0.84 s, not established                    |
| elk (4.1.11, 7)                                    | 10.15 / 10.22 / 8.96 s      | **−1.19 s (−12%)**, 5/5 beyond A/A | +9 ms (n.s.); tests phase −526 ms/file | −0.39 s, not established (load −34 ms, 5/5) |
| vinext template, unit (4.1.12, 267)                | 28.04 / 27.72 / 26.12 s     | **−1.92 s (−7%)**, 5/5             | −19 ms, 5/5                            | −0.48 s, not established (load −10 ms, 5/5) |
| react-router-website (4.1.4, 15)                   | 4.15 / 4.24 / 4.10 s        | −0.05 s, within noise              | −11 ms, 4/5 beyond A/A                 | within noise                                |
| tanstack.com chat suite (4.1.11, 238)              | 33.31 / 33.41 / 33.31 s     | 0.00 s                             | −6 ms, 1 of 10 rounds beyond A/A       | −0.28 s, within noise                       |

- **The gain follows how much transformed code each test file loads.**
  - svelte.dev's files load about 1.4 s of modules each, against about 60 ms of tests.
  - The vinext integration files load about 2.7 s each.
  - elk's tests import modules lazily while they run. Its gain is in the tests phase: fetch wait during tests is 1,406 → 1,086 ms per file.
  - tanstack.com's chat suite has about 11 module requests per file and spends its load time running externalized dependencies, so there's nothing to overlap.
- **Import time drops on every suite** (−18 to −372 ms per file), and fetch wait rises by part of that: the waiting moves into the prefetch.
- **Correctness:** test results are identical on every side of every suite (218 runs in total), with no flaky tests. Failures that exist at the project's commit occur on every side, including the project's own Vite.
- **Costs:**
  - **elk:** test environment setup is +91 ms per file on B in every round, beyond A/A. Not investigated; a guess is other workers' prefetches queuing on the shared server.
  - **vinext integration:** main is bimodal (6 of 24 A/A2 runs at 68–75 s instead of 86–94 s) while B is always 72.5–78 s. So B mostly removes main's slow mode; it doesn't beat its fast mode.
- **Vitest 4.1 drops `staticImports`** in two places:
  - the tmp-copy path (`getCachedResult`, used by the forks pool even with the cache off);
  - the fs module cache metadata.

  A 6-line patch in Vitest's main process fixes both. Prefetches per run with and without it:

  | Suite        | Unpatched | Patched                          |
  | ------------ | --------- | -------------------------------- |
  | elk          | 0         | ~2,850                           |
  | svelte.dev   | 0         | ~900 + ~1,300                    |
  | tanstack.com | 0         | ~3,100                           |
  | vinext       | —         | ~5,300 unit, ~48,600 integration |

  The vinext suites use the threads pool, which passes results through unchanged, so their cache-off runs needed no patch.

Data: `bench-data/framework-prefetch/<app>/` and `bench-data/vitest-prefetch/<suite>/`, each with a README.

## 6. What remains open

- **What in workerd drops requests under load.** The cap avoids it, but a Miniflare-only reproduction doesn't show it, so the missing piece of the app's setup is not identified (section 5).
- **elk Vitest environment setup** +91 ms per file with the prefetch. Not investigated.
- **vinext integration bimodality** on main. Cause not found.
- **Nuxt:** why pre-transform gains nothing, and why its RSS drops. Its server runner isn't Vite's, so the prefetch doesn't apply. Larger Nuxt apps (nuxt.com) were not measured.
- **Vitest 5.1 with P1:** the Vitest 5.1 data (section 2) is for e06f75a; the real-suite runs above are Vitest 4.1 with P1.

## Branches

- `feat/module-runner-prefetch` and `wip/module-runner-prefetch-final` 435ab59: the squashed commit.
- `wip/module-runner-prefetch-stall-fix` de78182: 7dff772 + the 64-fetch cap and its test.
- `wip/module-runner-prefetch-issue-order` 7dff772: b8094e0 + the stale-read fix and its test.
- Data and scripts for this analysis: `bench-data/waterfall-analysis/` and `bench-data/framework-pretransform/` on this branch.
- `wip/framework-pretransform-tanstack` c9f44c9, `wip/framework-pretransform-react-router` 4205b7b and `wip/framework-pretransform-solid` 7990a25 are the per-app sessions' branches; their data is cherry-picked here.
- Prefetch per-app branches, also cherry-picked here (`bench-data/framework-prefetch/`, `bench-data/vitest-prefetch/`):
  - dev server: `wip/framework-prefetch-tanstack` efb49ec, `-vinext` 3d413b9 (with the stall investigation), `-astro` 294da89, `-solid` 135e2aa, `-react-router` ac9495f;
  - Vitest: `wip/vitest-prefetch-tanstack` 4dbd0e3, `-vinext` a4e8152, `-react-router` ca1f514, `-elk` 58285c6, `-svelte.dev` 5909c93.
