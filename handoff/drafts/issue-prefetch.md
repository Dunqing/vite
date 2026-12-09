Title: Module runner: fetch static imports ahead of evaluation

### Problem

The module runner fetches a module only when evaluation reaches its import, so loading a graph is one `fetchModule` round trip per module, one after another. On svelte.dev's dev server, `fetchModule` is in flight for 3.1 s of a 4.0 s first page request.

`dev.preTransformRequests` (#24094) makes each answer ready sooner, but the requests stay serial. That is enough when the runner runs in the same process as the server. It is not when:

- **the runner is in another process or isolate** (workerd through `@cloudflare/vite-plugin`, Nitro workers, remote runners): every import is a real round trip;
- **the runner loads a different graph than the server sees** (Vitest): mocks, externalized packages and Vitest's module cache are decided in the worker. Vitest forces pre-transform off, and forcing it on slowed module loading by 23–35 ms per test file, because the server transformed modules the tests never requested.

### Proposal

`fetchModule` also returns the module's static imports (`staticImports`, from the SSR transform). When a module's code arrives, the runner starts fetching those imports through its own transport, at most 64 at a time. Evaluation order doesn't change. Because the requests go through the runner, they follow mocks, externalization and caches exactly as normal imports do.

Implementation: https://github.com/Dunqing/vite/tree/feat/module-runner-prefetch

### Results

First page request time (first request after `vite dev` is ready, until the full HTML arrives), vs main, median of 5 rounds:

- tanstack.com (workerd), same run: prefetch 0.77 and 0.79 on two pages, pre-transform 0.95 and 0.87. Final commit, separate run: 0.81 and 0.79, peak memory unchanged.
- vinext template (workerd), final commit: 0.70, peak memory +17%.
- In process (Astro docs, solid-docs, svelte.dev): prefetch and pre-transform each give about the same gain, and both together add nothing.

Vitest 4.1, whole-suite wall time, with a 6-line Vitest patch that passes `staticImports` through: svelte.dev −16%, elk −12%, vinext unit −7%, vinext integration (workerd pool) −17%, partly because main sometimes runs in a slower mode there that prefetch never showed. react-router-website (little module loading per file) and tanstack.com's chat suite were within noise. Test results were identical in every run. These were measured before the limit of 64 was added.

### Details

- **Compatibility:** a server that doesn't send `staticImports` keeps the current behavior; a runner that doesn't prefetch ignores the field.
- **Stale modules:** modules fetched ahead are only used by the `import()` that fetched them; another import re-checks them with the server, so no import gets a module that changed before it started.
- **Limit of 64:** without it, a module with 3,453 imports had ~3,500 requests in flight, and workerd's service binding dropped some, stalling the page for minutes. On svelte.dev, where one module has 1,244 imports, the limit may cost a few percent (not established).
- **Overlap with pre-transform:** the runner sends `prefetch: true`, and an environment that receives it stops pre-transforming, since its runner already requests those imports. Browser requests keep pre-transform.
- **Cost:** module runner bundle 73 → 74 kB.

### Questions

1. Is this direction acceptable, as a complement to #24094?
2. Naming of `staticImports` and the `prefetch` flag in the `fetchModule` protocol.
3. Should the limit of 64 be configurable?
4. Automatic pre-transform skip, or an explicit option?

Benchmark data and scripts: https://github.com/Dunqing/vite/tree/wip/module-runner-reuse-prototype-data/bench-data
