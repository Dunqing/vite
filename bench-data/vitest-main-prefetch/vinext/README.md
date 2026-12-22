# Module runner prefetch on Vitest main: cloudflare-workers-nextjs-saas-template (vinext), integration suite

Measured 2026-12-22 in one cloud session (4 vCPU, 15 GB, Node v22.24.0). Benchmark only; no Vite changes.

## Answer

Prefetch still helps on Vitest main with `fsModuleCache` on by default. Warm runs are clear. Cold runs have the same
direction but are bimodal, so single rounds don't separate them from noise.

| state | rounds           | wall s A / A2 / B     | B−A (of A)        | rounds beyond A/A spread     | load ms/file A / A2 / B |
| ----- | ---------------- | --------------------- | ----------------- | ---------------------------- | ----------------------- |
| cold  | r1–r5 (planned)  | 85.94 / 86.14 / 72.81 | −13.13 s (−15.3%) | 2 of 5 (A2−A −16.9 … +15.5)  | 2824 / 2817 / 2229      |
| cold  | r1–r10 (5 added) | 81.79 / 83.45 / 68.03 | −13.76 s (−16.8%) | 4 of 10 (A2−A −16.9 … +17.6) | 2656 / 2719 / 2051      |
| warm  | r1–r5            | 83.11 / 83.47 / 71.06 | −12.05 s (−14.5%) | 5 of 5 (A2−A −2.3 … +1.8)    | 2634 / 2655 / 2114      |

- **Warm:** B is lower in every round. One B run was unusually fast (55.0 s); without it the mean B−A is −8.4 s (−10%).
- **Cold, within each mode** (r1–r10, split at 77 s): slow runs B 80.1 s (n=3) vs main 88.3 s (n=13), −9%; fast runs
  B 62.9 s (n=7) vs main 72.1 s (n=7), −13%. B landed in the fast mode 7 of 10 times, main 7 of 20, so part of the
  −17% mean comes from that split. The five added rounds were run because the planned five could not settle cold.
- **Import time per file** (collect minus fetch wait) is the steadiest signal: B−A is −248 … −282 ms in every round of
  both states, against A2−A within ±19 ms. workerd only advances timers on I/O, so per-file times are coarse.
- **Tests:** identical on every side and run, warm-ups included: 57 files passed, 577 passed | 12 skipped (589), exit 0.
- **Prefetch ran** (counting copy of B's runner, one run per state, not in the stats): cold 34,932 issued / 34,715 used,
  warm 35,044 / 34,830. Every measured B run also sent `prefetch: true` on each fetch RPC (server counters).

## Vitest's warm snapshot and prewarm

- `fetchWarmModules` **ran on all sides, 57 calls per run, and did next to nothing here**: 111–112 entries in total,
  about 2 per call, cold and warm alike. Each worker makes one snapshot at the first dependency import, which is the
  setup file's. At that point the server has not yet transformed the test file, so the walk from it finds nothing.
  `verify/warm-snapshot-diag.jsonl` shows the requested files, returned keys and graph size (3–4 nodes) for the first
  three calls of one cold and one warm run. Every other module still takes one `fetch` RPC: about 33,720 per run on A
  and 33,745 on B.
- **Prewarm never ran** (0 calls): `PoolRunner.prewarm` only covers the `forks` and `threads` workers.
- So this project says nothing about how prefetch and the warm snapshot interact when the snapshot is full.

## Compared with Vitest 4.1.12

From `wip/vitest-prefetch-final-vinext` (same project commit and B commit, a different machine and date):

| state | Vitest 4.1.12: A / B wall s, B−A | Vitest main: A / B wall s, B−A   |
| ----- | -------------------------------- | -------------------------------- |
| cold  | 82.21 / 68.56, −13.64 s (−16.6%) | 85.94 / 72.81, −13.13 s (−15.3%) |
| warm  | 78.29 / 66.50, −11.79 s (−15.1%) | 83.11 / 71.06, −12.05 s (−14.5%) |

The states are not the same: in 4.1 "cold" meant no fs module cache and "warm" turned it on. Here it is on in both,
cold starts from empty caches and warm is the run right after. In that 4.1 rerun main's fast mode showed up only in warm
runs (4 of 12 below 76 s, 0 of 12 cold) and B stayed out of main's slow range. Here it shows up only in cold runs.

Runs per wall-time mode (split at 77 s, measured rounds):

| side | cold r1–r10, fast / slow | warm r1–r5, fast / slow |
| ---- | ------------------------ | ----------------------- |
| A    | 4 / 6                    | 0 / 5                   |
| A2   | 3 / 7                    | 0 / 5                   |
| B    | 7 / 3                    | 4 / 1                   |

In warm, B's four "fast" runs are 55.0 and 72.1–76.2 s; this split describes main's two modes better than B's.

## Setup

- Project: LubomirGeorgiev/cloudflare-workers-nextjs-saas-template at c2d247d, `@cloudflare/vitest-plugin` 1.9.2,
  installed Vite 8.3.8, pnpm 12.23.0 (`install --frozen-lockfile`, then the overrides below).
- Vitest: vitest-dev/vitest 5570eb09 (5.2.0-beta.3), `pnpm build` with the patch below, `pnpm pack` of `vitest` and
  `@vitest/{expect,mocker,pretty-format,snapshot,spy,utils}`, installed through `overrides`
  (`patches/saas-pnpm-workspace.patch`, `patches/saas-pnpm-lock.yaml.gz`). The same build on every side.
- Vite, one worktree and build each: A = 7ef42b1, A2 = 7ef42b1 again (A/A), B = 435ab59. Each run re-links
  `node_modules/.pnpm/vite@*/node_modules/vite` and verifies the resolved path, commit and `prefetchImports` count.
- `@cloudflare/vite-plugin`'s bundled module runner was re-bundled and swapped per run (`module-runner-bundles/`), as
  before. **This suite doesn't execute it**: the integration config has no `cloudflare()` plugin, and workerd loads the
  linked Vite's `dist/node/module-runner.js` (the counting copy there is the one that counted).
- Command: `CLOUDFLARE_VITE_FORCE_LOCAL=true vitest run --config vitest.integration.config.ts --reporter=dot
  --reporter=scripts/phase.mjs`, one process, offline (`scripts/offline.sh`), Vitest defaults.
- States: cold deletes the side's `node_modules/.vite` and `node_modules/.vitest-cache` first (so the deps optimizer
  is cold too); warm is the next run of the same side. Each side has its own pair. Warm runs also reuse Vitest's
  `results.json`, so file order follows the cold run's durations.
- Rounds (`scripts/rounds.sh`): warm-up w0 (discarded) and r1–r5, side order rotated, cold then warm per side.
  r6–r10 (`scripts/extra-cold.sh`) are cold only.

## Changes needed for Vitest main to work with the pool

`@cloudflare/vitest-plugin` 1.9.2 warns that 5.2.0-beta.3 is unsupported. One thing broke: Vitest 22942f4fc statically
imports `measureMemory` from `node:vm`, which the pool's shim doesn't export (1.13.2's doesn't either), so no worker
started. `scripts/patch-pool-node-vm.sh` appends a stub export; only the vm pools call it. Applied once, for all sides.
The pool already reads `cached` and `fetchWarmModules` results on the Node side and keeps extra fields.

`scripts/patch-vitest-counters.mjs` adds counters only (fetch, warm snapshot, prewarm, prefetch), on every side.

## Vitest passthrough patch

Vitest rebuilds a cached result field by field and drops `staticImports`. This carries it through the three cache-hit
paths: the in-memory one, the on-disk fs module cache, and the `fetchWarmModules` snapshot. The last is needed for a
runner to prefetch below a snapshot hit; with about 2 entries per call it has little effect here. A server that sends no
`staticImports` is unaffected.

```diff
diff --git a/packages/vitest/src/node/cache/fsModuleCache.ts b/packages/vitest/src/node/cache/fsModuleCache.ts
index 61220884e..bf013cb67 100644
--- a/packages/vitest/src/node/cache/fsModuleCache.ts
+++ b/packages/vitest/src/node/cache/fsModuleCache.ts
@@ -190,6 +190,7 @@ export class FileSystemModuleCache {
       mappings: meta.mappings,
       moduleType: meta.moduleType,
       deps: meta.deps,
+      staticImports: meta.staticImports,
       dynamicDeps: meta.dynamicDeps,
       staticMocks: meta.staticMocks,
       hasCoverageData: meta.hasCoverageData,
@@ -213,6 +214,7 @@ export class FileSystemModuleCache {
         mappings,
         moduleType: fetchResult.moduleType,
         deps: transformResult?.deps,
+        staticImports: (fetchResult as { staticImports?: string[] }).staticImports,
         dynamicDeps: transformResult?.dynamicDeps,
         staticMocks: transformResult?.__vitestStaticMocks,
         hasCoverageData: coverageData !== undefined,
@@ -695,6 +697,7 @@ export interface CachedInlineModuleMeta {
   imports: CachedModuleImports
   moduleType?: ModuleType
   deps?: string[]
+  staticImports?: string[]
   dynamicDeps?: string[]
   staticMocks?: StaticMockCall[] | null
   hasCoverageData?: boolean
diff --git a/packages/vitest/src/node/environments/transformService.ts b/packages/vitest/src/node/environments/transformService.ts
index d7025ed2c..cafd59dfa 100644
--- a/packages/vitest/src/node/environments/transformService.ts
+++ b/packages/vitest/src/node/environments/transformService.ts
@@ -248,6 +248,9 @@ export class ModuleTransformService {
     // only after the cache is read back in the next one
     if ('code' in result && moduleGraphModule.transformResult) {
       moduleGraphModule.transformResult.__vitestTmp = cachePath
+      moduleGraphModule.transformResult.__vitestStaticImports = (
+        result as { staticImports?: string[] }
+      ).staticImports
     }
     return cachedResult
   }
@@ -359,6 +362,7 @@ export class ModuleTransformService {
         tmp: moduleGraphModule.transformResult.__vitestTmp,
         url: moduleGraphModule.url,
         invalidate: false,
+        staticImports: moduleGraphModule.transformResult.__vitestStaticImports,
         moduleType: await this.cachedModuleType(
           moduleGraphModule.file,
           moduleGraphModule.transformResult.code,
@@ -409,6 +413,7 @@ export class ModuleTransformService {
       __vitestModuleType: moduleType,
       __vitestStaticMocks: cachedModule.staticMocks,
       __vitestSourceMap: cachedModule.sourceMap ?? null,
+      __vitestStaticImports: cachedModule.staticImports,
     }

     // we populate the module graph to make the watch mode work because it relies on importers
@@ -434,6 +439,7 @@ export class ModuleTransformService {
       url: moduleGraphModule.url,
       invalidate: false,
       moduleType,
+      staticImports: cachedModule.staticImports,
     }
   }

@@ -674,6 +680,7 @@ function getCachedResult(
     url: result.url,
     invalidate: result.invalidate,
     moduleType: result.moduleType,
+    staticImports: (result as { staticImports?: string[] }).staticImports,
   }
 }

@@ -715,6 +722,7 @@ declare module 'vite' {
     // `experimental.fsModuleCache` store or the forks pool's tmp copies
     __vitestTmp?: string
     __vitestModuleType?: ModuleType
+    __vitestStaticImports?: string[]
     // set by the hoistMocks plugin; null when the file was not hoisted
     __vitestStaticMocks?: StaticMockCall[] | null
     // the source map sent to workers; null when the module has none
diff --git a/packages/vitest/src/node/pools/rpc.ts b/packages/vitest/src/node/pools/rpc.ts
index 1a20afbf6..209837a22 100644
--- a/packages/vitest/src/node/pools/rpc.ts
+++ b/packages/vitest/src/node/pools/rpc.ts
@@ -162,6 +162,7 @@ export function createMethodsRPC(
           url: node.url,
           invalidate: false,
           moduleType: transformResult.__vitestModuleType,
+          staticImports: transformResult.__vitestStaticImports,
         }
         warm[node.url] = entry
         if (node.id !== node.url) {
diff --git a/packages/vitest/src/types/general.ts b/packages/vitest/src/types/general.ts
index 24f97d871..38f4784da 100644
--- a/packages/vitest/src/types/general.ts
+++ b/packages/vitest/src/types/general.ts
@@ -87,6 +87,7 @@ export interface FetchCachedFileSystemResult {
   url: string
   invalidate: boolean
   moduleType?: ModuleType
+  staticImports?: string[]
 }

 // These need to be compatible with Tinyrainbow's bg-colors, and CSS's background-color
```

## Files

`summary.md` (tables, paired differences, modes; `node scripts/summ.mjs runs`), `runs/{cold,warm}/` (`results.jsonl`,
per-run phase and counter JSON), `runs/logs.tgz`, `runs/rounds.log`, `runs/extra-cold.log`, `verify/` (B smoke and
counting runs, the snapshot diagnostic), `scripts/`, `patches/`, `module-runner-bundles/`.

The committed `scripts/*.mjs` were reformatted by the repository's commit hook after they ran.
