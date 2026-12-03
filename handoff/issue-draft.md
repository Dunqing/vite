Title: Module runner: fetch static imports in parallel instead of one at a time

### Description

The module runner fetches a module only when evaluation reaches its import, so a module graph loads one `fetchModule` round trip at a time. This affects every runner, with or without HMR.

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="https://raw.githubusercontent.com/Dunqing/vite/wip/module-runner-reuse-prototype-data/bench-data/waterfall/waterfall-dark.png">
  <img alt="fetchModule timeline for a 15-module graph: on main each fetch waits for the previous one (115 ms); with prefetch, fetches overlap and evaluation order is unchanged (79 ms)" src="https://raw.githubusercontent.com/Dunqing/vite/wip/module-runner-reuse-prototype-data/bench-data/waterfall/waterfall-light.png">
</picture>

I'd like to fetch a module's static imports in parallel as soon as its code arrives, and keep evaluating in import order. I can send a PR.

### Suggested solution

- `fetchModule` returns the module's static imports (`staticImports`), which the SSR transform already collects.
- The runner starts fetching them all as soon as the module's code arrives, and evaluates modules in the same order as today.
- Results are only used by the `runner.import()` (or dynamic import) that fetched them, so a later import never gets a module that changed in between.
- It is always on. A server that doesn't send `staticImports` gets today's one-at-a-time behavior.

Implementation: https://github.com/Dunqing/vite/tree/feat/module-runner-prefetch

Results ([data](https://github.com/Dunqing/vite/tree/wip/module-runner-reuse-prototype-data/bench-data)):

- svelte.dev dev SSR: first render 12–16% faster, same HTML.
- 1,000-module synthetic graph, cold: about 2x faster in process, in a worker and through `ssrLoadModule`.
- Vitest: no change as is. With a small Vitest change to keep `staticImports` in its module cache, import time per test file drops from 76 to 25 ms (vueuse) and from 176 to 31 ms (base-ui-solid).

Trade-offs:

- If an import fails, modules already fetched ahead were transformed for nothing, and a module whose fetch ahead failed is transformed twice.
- Overlapping imports that share a module don't share fetched results, so some extra cache checks happen (no transforms). On svelte.dev's tutorial page that's about 170 more requests than main's 2,337 (up to about 420), with no effect on timing.
- Runner subclasses that override `directRequest` or `cachedRequest` must pass the callstack through to keep prefetching.
- The module runner bundle grows by 1.8 kB.

### Alternative

#23822 also fetches static imports in parallel, but only with HMR on, scans imports from the transformed code, and reuses fetched modules across imports. This proposal works with or without HMR and uses the server's list. Happy to combine the two.

### Questions

- Is adding `staticImports` to the `fetchModule` result OK?
- Is tracking the import through the callstack acceptable?
