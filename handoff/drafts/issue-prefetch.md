Title: Module runner: fetch static imports before evaluation

### Description

The module runner asks the server for a module only when the code that imports it runs. So it loads modules one at a time: request one module, wait, run it, then request the next. On the [svelte.dev](https://github.com/sveltejs/svelte.dev) dev server, the first page request takes 4.0 s, and 3.1 s of that is spent waiting on `fetchModule`.

`dev.preTransformRequests` (#24094) helps: the server starts transforming imports early, so each answer is ready sooner. But the runner still sends its requests one by one. This is fine when the runner runs in the same process as the server. It is not enough when:

- the runner runs in another process, such as workerd with `@cloudflare/vite-plugin`. Each request has real network cost.
- the runner needs different modules than the server expects. Vitest decides mocks and externals itself, and it turns pre-transform off. When I turned it on, each test file loaded 23–35 ms slower, because the server transformed modules that no test used.

### Suggested solution

`fetchModule` also returns the module's static imports as `staticImports` (the SSR transform already knows them). When the runner gets a module, it starts fetching that module's imports right away, up to 64 at a time. Modules still run in the same order as before. The runner sends these requests itself, so mocks, externals and caches work the same as for a normal import.

Prototype: https://github.com/Dunqing/vite/tree/feat/module-runner-prefetch

First page request time on two apps that run in workerd (median of 5 rounds):

| Page                                                                                              | main   | With prefetch | Peak memory |
| ------------------------------------------------------------------------------------------------- | ------ | ------------- | ----------- |
| [tanstack.com](https://github.com/TanStack/tanstack.com) `/`                                      | 23.2 s | 19% faster    | same        |
| [tanstack.com](https://github.com/TanStack/tanstack.com) `/blog`                                  | 23.7 s | 21% faster    | +3%         |
| [vinext template](https://github.com/LubomirGeorgiev/cloudflare-workers-nextjs-saas-template) `/` | 34.3 s | 30% faster    | +17%        |

In an earlier run with the same setup, pre-transform alone made these pages 5%, 13% and 17% faster. On apps where the runner is in the same process ([Astro docs](https://github.com/withastro/docs), [solid-docs](https://github.com/solidjs/solid-docs), svelte.dev), prefetch and pre-transform give about the same gain, and using both gives no extra gain.

Vitest 4.1, time for the whole test suite (mean of 5 rounds). Vitest needs a 6-line patch to pass `staticImports` to the runner:

| Suite                                                                                                                     | Test files | main   | With prefetch |
| ------------------------------------------------------------------------------------------------------------------------- | ---------- | ------ | ------------- |
| [vinext template](https://github.com/LubomirGeorgiev/cloudflare-workers-nextjs-saas-template), integration (workerd pool) | 57         | 82.2 s | 17% faster    |
| [svelte.dev](https://github.com/sveltejs/svelte.dev)                                                                      | 10         | 8.8 s  | 16% faster    |
| [elk](https://github.com/elk-zone/elk)                                                                                    | 7          | 8.0 s  | 12% faster    |
| [vinext template](https://github.com/LubomirGeorgiev/cloudflare-workers-nextjs-saas-template), unit                       | 267        | 24.9 s | within noise  |
| [react-router-website](https://github.com/remix-run/react-router-website)                                                 | 15         | 3.4 s  | within noise  |
| [tanstack.com](https://github.com/TanStack/tanstack.com) chat                                                             | 238        | 36.3 s | no change     |

Suites that load more code per test file gain more. For example, each svelte.dev test file spends about 1 s loading modules, much more than it spends running tests. The tanstack.com chat suite loads only about 11 modules per file, so there is little to speed up. On vinext integration, main took under 76 s in only 4 of 24 runs (fastest 62 s), and every prefetch run took 54–71 s. Test results were the same in every run.

Other details:

- **Compatibility:** if the server doesn't send `staticImports`, the runner works as it does today. Older runners ignore the new field.
- **Changed files:** a prefetched module is only used by the import that fetched it, or by imports that started before it was fetched. So an import never gets an old version of a module that changed after the import started. Dynamic imports are not prefetched.
- **Limit of 64:** without a limit, one module with 3,453 imports sent about 3,500 requests at once, and workerd lost some of them. On the svelte.dev dev server (one of its modules has 1,244 imports), the first page request was 3% slower with the limit than without it over 10 rounds. That is within the noise between two runs of main.
- **Pre-transform:** the runner sends `prefetch: true`. Then the environment turns off pre-transform, because the runner already fetches those imports. The browser environment, and runners that don't send the flag, still use pre-transform.
- **Size:** the module runner bundle grows from 73 kB to 74 kB.

### Alternative

Pre-transform alone (#24094) helps when the runner is in the same process, but the requests are still sent one by one, and it doesn't work well for Vitest. vitest-dev/vitest#12149 (`experimental.lazyImports`, a draft) sends all of a test file's static imports in one request. It is opt-in and only for Vitest. This proposal works for every module runner and is on by default.

### Additional context

Questions:

1. Would you accept this, together with #24094?
2. Are `staticImports` and `prefetch` good names for the new `fetchModule` fields?
3. Should the limit of 64 be configurable?
4. Should prefetch turn off pre-transform automatically, or should that be an option?

Benchmark data and scripts: https://github.com/Dunqing/vite/tree/wip/module-runner-reuse-prototype-data/bench-data

Vitest data for the table above: [vinext](https://github.com/Dunqing/vite/tree/wip/vitest-prefetch-final-vinext), [svelte.dev](https://github.com/Dunqing/vite/tree/wip/vitest-prefetch-final-svelte.dev), [elk](https://github.com/Dunqing/vite/tree/wip/vitest-prefetch-final-elk), [react-router-website](https://github.com/Dunqing/vite/tree/wip/vitest-prefetch-final-react-router), [tanstack.com](https://github.com/Dunqing/vite/tree/wip/vitest-prefetch-final-tanstack)
