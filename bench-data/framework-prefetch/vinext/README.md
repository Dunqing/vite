# vinext template: module runner prefetch (P1) vs main, with and without pre-transform

Status: **blocked before measuring.** workerd rejects the unmodified runner file of both builds.

App: LubomirGeorgiev/cloudflare-workers-nextjs-saas-template at c2d247d, vinext 1.4.6,
`@cloudflare/vite-plugin` 1.70.1 (server code in workerd), `CLOUDFLARE_VITE_FORCE_LOCAL=true`.
Installed with pnpm 12.23.0 `--frozen-lockfile`; drizzle-kit and skills build scripts left unapproved.
Node 22.23.5, 4 vCPU.

Builds (one worktree each, `build.sh`): M and M2 at 7ef42b1 (Vite 8.4.1), P at 7dff772
(7ef42b1 + b8094e0 + 7dff772, the module runner prefetch). Only P's `dist/node/module-runner.js`
contains `prefetchImports`.

## The blocker

`@cloudflare/vite-plugin` serves `dist/workers/runner-worker/module-runner.js` to workerd as the
single module `workers/runner-worker/vite/module-runner`. Its shipped file is a re-bundle of Vite
8.3.4's runner with no imports. Vite's own `dist/node/module-runner.js` (both 7ef42b1 and 7dff772)
starts with `import { DevRuntime } from "rolldown/experimental/runtime"`, which workerd can't load:

```
AssertionError [ERR_ASSERTION]: Unexpected error: no match for module: rolldown/experimental/runtime.
    at Object.unsafeModuleFallbackService (.../@cloudflare/vite-plugin/dist/index.mjs:154157:5)
service core:user:cloudflare-workers-nextjs-saas-template: Uncaught Error: No such module "workers/runner-worker/vite/rolldown/experimental/runtime".
  imported from "workers/runner-worker/vite/module-runner"
MiniflareCoreError [ERR_RUNTIME_FAILURE]: The Workers runtime failed to start.
```

Same error for M and P; the dev server exits before "ready".

Possible workaround, checked on one sample each (round 0, includes dependency optimization, not a
result): re-bundle each build's runner with rolldown/experimental/runtime inlined
(`cd vite-X/packages/vite && ../../node_modules/.bin/rolldown dist/node/module-runner.js --format esm`),
as the plugin's own build does, and swap that in. Both start and serve `/` with 200
(`trial/rebundled-*.log`); P's bundle keeps `prefetchImports` and makes fewer ssr `fetchModule`
calls (11,768 vs 12,231).

The `D1_ERROR: no such table: cms_entry` lines in the logs also appear in the earlier pre-transform
run (local D1 not migrated); the page still returns 200.

## Scripts

`link.sh <M|M2|MP|P|PP|orig>` links the app's Vite to a build, swaps the workerd runner
(removing the file first: it is hardlinked into the pnpm store) and prints what it verified.
`rounds.sh` rotates the five sides; `run-one.mjs` is the pre-transform harness with MP/PP setting
`BENCH_PT=1` and the verification recorded per sample.
