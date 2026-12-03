Closes #ISSUE

The module runner fetches a module only when evaluation reaches its import, so loading a graph costs one `fetchModule` round trip per module, one after another, with or without HMR.

`fetchModule` now also returns the module's static imports from the SSR transform as `staticImports`. When a module's code arrives, the runner starts fetching all those imports at once and hands each result to the import it was fetched for. Evaluation order and error reporting are unchanged.

Results fetched ahead belong to the `runner.import()` call (or dynamic import) that fetched them and are dropped when it settles, so a later import never uses a module that changed in between. The import is tracked through the callstack `directRequest` already passes down. Prefetching has no option: a server that doesn't send `staticImports` gets the old one-at-a-time behavior.

### Results

- Synthetic 1,000-module graph, cold load: 2562 → 1012 ms in process, 2822 → 1032 ms in a worker (4 rounds); warm loads within noise.
- svelte.dev dev SSR (M4 Max, 10 rounds, A/A control): first render 12–16% faster (`/`, fresh dep cache: 1018 → 856 ms median), identical HTML, same peak memory.
- base-ui-solid Vitest browser mode: 88.6 → 83.7 s wall; vueuse unit tests (jsdom): import time per test file 76 → 25 ms, wall time unchanged (jsdom setup dominates). Both need Vitest to keep `staticImports` in its fs module cache, which I'll follow up on there.

Data and scripts: `bench-data/` on https://github.com/Dunqing/vite/tree/wip/module-runner-reuse-prototype-data and https://github.com/Dunqing/vite/tree/wip/module-runner-prefetch-data.

### Trade-offs

- On a failed import, modules already fetched ahead have been transformed but are never evaluated, and a module whose fetch ahead failed is fetched again at its import (transformed twice, one error shown).
- Overlapping imports that share a module don't use each other's results; the one that evaluates it re-checks its imports with the server (on svelte.dev's tutorial page about 170 more `{ cache: true }` calls than main's 2,337, up to about 420, with no effect on timing). Sharing them could use a module that changed after the other import fetched it.
- Subclasses overriding `directRequest` or `cachedRequest` must pass the callstack through, or their imports aren't fetched ahead.
- The module runner bundle grows from 70.61 to 72.37 kB (limit 71 → 73 kB).

### Relation to #23822

#23822 prefetches only with HMR on, scans dependencies from the transformed code, and reuses modules across imports. This PR is an alternative that works with or without HMR (`ssrLoadModule`, Vitest), uses the server's list, and doesn't reuse across imports.

### Tests

`server-prefetch.spec.ts` covers parallel fetching without HMR, evaluation order, errors, circular imports, a server without `staticImports`, dynamic imports, and that a module fetched ahead by a failed import isn't used after an edit, including while another import is in progress. The last two fail without the per-import scoping.

AI disclosure: I used Claude Code (Claude Opus 5.5) to write the code and tests; <!-- describe how you reviewed it -->
