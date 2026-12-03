# Why PP stalls on `/`, and where P's extra memory goes

Same setup as `../README.md`: vinext template c2d247d, `@cloudflare/vite-plugin` 1.70.1, per-side cache dirs,
re-bundled workerd runners. New side F: branch `wip/module-runner-prefetch-stall-fix` at de78182 (7dff772 plus one
commit), runner bundle md5 `9a93bbd2c0ac662da6f5cab0a1d179fa`. FP is F with pre-transform on.

## Summary

- **Stall, cause found (high confidence for this app).** One module, `@icons-pack/react-simple-icons/index.mjs`,
  has 3,453 static imports. P1's runner prefetches all of them at once, so about 3,500 `invoke` calls are open
  together on the plugin's workerd → Node service binding. With pre-transform on, Vite answers each in about 0 ms,
  but the calls reach Vite only in waves separated by idle gaps. 480 of them fail after about 157 s with
  `Network connection lost`; the plugin retries those and the retries succeed. The failed attempts never reach
  Vite. Vite isn't waiting on anything: there are no pending transforms and the dependency optimizer is idle.
- **Where the requests are lost (medium confidence).** In workerd/Miniflare's service-binding path, or in how the
  plugin uses it under this load. Not in Vite's pre-transform or optimizer. A Miniflare-only repro (`repro.mjs`)
  did not reproduce it, so the app's setup contributes something more that I did not isolate.
- **Fix candidate:** cap prefetches at 64 at once, and start a queued one at once when an import needs it.
  FP/PP cold is 0.234, and FP is the fastest side.
- **Memory, cause found (high confidence).** The extra memory is in the Node dev server and in workerd. In Node
  it is short-lived garbage from transforming thousands of modules at once, not data the prefetch holds: the live
  heap after a forced GC is 550–560 MiB on every side. In workerd it comes from ~3,500 results in flight. The cap
  returns workerd to M's level and cuts P's extra total RSS from +54% to +17%.

## 1. The stall

Each diagnostic is one PP sample on `/` (`diag-run.sh`; data in `data.tgz`):

- `out-pp1`: server state every 2 s (`bench-diag.vite.config.ts.tmpl`): in-flight `fetchModule` calls per
  environment, `environment._pendingRequests`, and optimizer metadata.
  - From ~43 s to the end of the request (~160 s), nothing is in flight and nothing is pending on the server.
  - Optimizer metadata doesn't change: 75 optimized deps in `ssr`, 78 in `rsc`, 96 in `client`, and 0
    discovered in each, throughout the sample.
- `out-pp2`: every `fetchModule` start and end (`diag.jsonl.fetch`).
  - There are four gaps of 3–88 s, each right after a burst of `@icons-pack/react-simple-icons/icons/*.mjs`
    fetches: 1,635 at 39–42 s, 1,020 at 62–64 s, 519 at 109–110 s, 279 at 197 s.
  - Each icon is fetched once. Vite answers in a median of 0 ms (max 9 ms), since pre-transform already
    transformed them.
- `out-pp3`: the plugin's `invoke` timed inside workerd (`runner-worker-invoke-timing.patch`, applied to
  `dist/workers/runner-worker/index.js` for these samples, then restored).
  - Up to 3,497 invokes are in flight at once.
  - Binding fetches take up to 157 s, all of it in `fetch()` (body parsing takes under 200 ms).
  - 480 attempts fail after about 157 s with `Network connection lost`, and their retries (attempt 1) succeed.
- `out-p1`: the same instrumentation for P (no pre-transform).
  - Up to 3,522 invokes are in flight, but all 3,453 icon fetches reach Vite within 2 s (37–38 s).
  - Vite takes ~6 s each, because it transforms them all concurrently on demand. No errors; cold 28.7 s.
- `out-fp1`: FP with the fix: cold 25.2 s, at most 68 invokes in flight, no errors.
- CPU (`cpu.txt` in each directory): during PP's gaps, both vite and workerd are near 0%.

So the request is waiting on service-binding calls that workerd hasn't delivered to Node. The difference between
P and PP is how fast Vite answers. When every call is slow (P), they all get delivered. When answers come back at
once (PP), the remaining queued calls stall, and some are dropped after ~157 s. That last part is inferred from
the timings, not observed inside workerd.

`repro.mjs` (Miniflare 5 from the app; a worker or Durable Object sending N concurrent binding fetches to a Node
handler) did not reproduce it:

| Case                                       | Time  | Errors |
| ------------------------------------------ | ----- | ------ |
| 3,500 calls, instant, worker               | 2.0 s | 0      |
| 3,500 calls, instant, Durable Object       | 4.1 s | 0      |
| 3,500 calls, 6 s delay, Durable Object     | 9.5 s | 0      |
| 3,500 calls, 40 KB answers, Durable Object | 4.3 s | 0      |

Things in the app the repro does not have:

- the runner's calls run inside `runInRunnerObject` (a Durable Object callback reached over RPC from the request);
- the request comes through the plugin's proxy worker;
- the HMR WebSocket;
- answers that are real `fetchModule` results.

### Fix candidate (`wip/module-runner-prefetch-stall-fix`, de78182)

`runner.ts`:

- at most `MAX_PREFETCHES = 64` prefetches run at once; the rest wait in a FIFO queue;
- `takePrefetched` starts a queued prefetch immediately when evaluation needs it, so the queue never delays an
  import;
- a queued prefetch whose load has already settled resolves to `undefined` without fetching.

Also:

- a test (`fetches at most 64 imports ahead at once`): 200 imports, at most 64 loading at once, evaluation order
  unchanged. It fails on 7dff772 (200 at once) and passes here. All 111 runtime tests pass.
- the module-runner size budget goes from 73 to 74 kB (73.5 kB).

`fix-results.jsonl`, `fix-summary.txt`: `/`, rounds 1–3 kept after a warm-up, sides rotated, all 200.

| Side | Cold median (3 rounds)   | Cold vs M | Peak RSS vs M | Node / workerd peak, MiB |
| ---- | ------------------------ | --------- | ------------- | ------------------------ |
| M    | 39.5 s (33.8–40.1)       | 1         | 1 (2,093 MiB) | 1,198 / 887              |
| MP   | 30.3 s                   | 0.842     | 1.301         | 1,783 / 911              |
| P    | 27.6 s                   | 0.707     | 1.543         | 2,033 / 1,188            |
| PP   | **106.7 s** (96.4–181.2) | 2.851     | 1.422         | 1,805 / 1,164            |
| F    | 25.6 s                   | 0.695     | **1.170**     | 1,484 / 934              |
| FP   | **23.1 s** (22.5–27.1)   | **0.666** | 1.314         | 1,801 / 925              |

Per round:

- FP/PP cold is 0.234 (0.128–0.254); FP/MP is 0.742 (0.684–1.015); F/P is 0.928 (0.829–1.018).
- F/P peak RSS is 0.758.

This run has no A/A side. The main run's A/A spread on `/` was 0.94–1.05.

Transforms are identical on every side. ssr `fetchModule` calls: M 12,236, MP 12,157, P 11,779, PP 11,700,
F 11,981, FP 11,870. With the cap, a few more imports are fetched at evaluation time instead of ahead.

## 2. Memory

Per-process peak RSS (VmHWM), from the table above:

- workerd: P adds ~300 MiB over M (1,188 vs 887). F is back at M's level (934).
- Node: P adds ~835 MiB (2,033 vs 1,198) and MP ~585 MiB. F adds ~285 MiB (1,484).

Node, one sample each (`out-mem-*`: `process.memoryUsage()` every 500 ms):

- The growth is all JS heap; `external` and `arrayBuffers` stay at 40–50 and 3–13 MiB.
- Peak `heapUsed`: M 854, MP 1,447, P 1,371, F 1,143 MiB.
- At most 3,526 ssr `fetchModule` calls are in flight on P (65 on F, 19 on MP, 7 on M).

The same with a full GC before each snapshot (`out-gc-*`, `NODE_OPTIONS=--expose-gc`, `BENCH_DIAG_GC=1`; cold times
in these samples are distorted):

| Side | Live heap max (after GC) | heapUsed max before GC (500 ms windows) | Node peak RSS |
| ---- | ------------------------ | --------------------------------------- | ------------- |
| M    | 550 MiB                  | 562                                     | 917           |
| MP   | 558                      | 782                                     | 1,163         |
| P    | 559                      | 886                                     | 1,318         |
| F    | 559                      | 587                                     | 998           |

The live data is the same on every side. The difference is garbage: concurrent transforms allocate faster, and
V8 grows the heap before collecting. Pre-transform does this too (MP). The cap reduces it, since at most ~64
transforms are driven by the runner at once.

workerd's extra ~300 MiB on P matches ~3,500 requests and parsed results in flight at once. That is inferred: I
did not measure inside workerd's isolate. With the cap it goes away (F 934 vs M 887).

## Files

- `diag-run.sh`: one sample with the diagnostic wrapper and CPU sampling.
- `bench-diag.vite.config.ts.tmpl`: `BENCH_DIAG`, `BENCH_DIAG_MS`, `BENCH_DIAG_GC`.
- `runner-worker-invoke-timing.patch`: temporary instrumentation of the plugin's `invoke`.
- `repro.mjs`: the Miniflare-only attempt.
- `rounds-sides.sh`, `link.sh` (adds F/FP), `run-one.mjs` (adds `peak_rss_by_proc`).
- `data.tgz`: all diagnostic samples and the fix run's logs.
