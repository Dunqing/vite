Title: Module runner: prefetch static imports

### Description

The module runner requests a module only when the code that imports it runs. So modules load one by one: request, wait, run, then request the next. On the [svelte.dev](https://github.com/sveltejs/svelte.dev) dev server, the first page request takes 4.0 s, and 3.1 s of that is waiting for `fetchModule`.

`dev.preTransformRequests` (#24094) helps, because the server starts transforming imports early. But the runner still sends one request at a time. That is fine when the runner is in the same process as the server. It is not enough when:

- The runner is in another process, like workerd with `@cloudflare/vite-plugin`. Every request costs a round trip.
- The runner needs different modules than the server expects. Vitest handles mocks and externals itself and turns pre-transform off. When I turned it on, each test file loaded 23–35 ms slower, because the server transformed modules that no test used.

### Suggested solution

`fetchModule` also returns the module's static imports as `staticImports`. The SSR transform already knows them. When the runner gets a module, it starts fetching those imports at once, up to 64 at a time. Modules still run in the same order. The runner sends these requests itself, so mocks, externals and caches work as for a normal import.

Prototype: https://github.com/Dunqing/vite/tree/feat/module-runner-prefetch

First page request time, two apps running in workerd (median of 5 rounds):

| Page                                                                                              | main   | With prefetch | Peak memory |
| ------------------------------------------------------------------------------------------------- | ------ | ------------- | ----------- |
| [tanstack.com](https://github.com/TanStack/tanstack.com) `/`                                      | 23.2 s | 19% faster    | same        |
| [tanstack.com](https://github.com/TanStack/tanstack.com) `/blog`                                  | 23.7 s | 21% faster    | +3%         |
| [vinext template](https://github.com/LubomirGeorgiev/cloudflare-workers-nextjs-saas-template) `/` | 34.3 s | 30% faster    | +17%        |

In an earlier run, pre-transform alone made these pages 5%, 13% and 17% faster. When the runner is in the same process ([Astro docs](https://github.com/withastro/docs), [solid-docs](https://github.com/solidjs/solid-docs), svelte.dev), prefetch and pre-transform give about the same gain, and using both doesn't add more.

Whole test suite time with Vitest 4.1 (mean of 5 rounds). Vitest needs a 6-line patch to pass `staticImports` to the runner:

| Suite                                                                                                                     | Test files | main   | With prefetch |
| ------------------------------------------------------------------------------------------------------------------------- | ---------- | ------ | ------------- |
| [vinext template](https://github.com/LubomirGeorgiev/cloudflare-workers-nextjs-saas-template), integration (workerd pool) | 57         | 82.2 s | 17% faster    |
| [svelte.dev](https://github.com/sveltejs/svelte.dev)                                                                      | 10         | 8.8 s  | 16% faster    |
| [elk](https://github.com/elk-zone/elk)                                                                                    | 7          | 8.0 s  | 12% faster    |
| [vinext template](https://github.com/LubomirGeorgiev/cloudflare-workers-nextjs-saas-template), unit                       | 267        | 24.9 s | within noise  |
| [react-router-website](https://github.com/remix-run/react-router-website)                                                 | 15         | 3.4 s  | within noise  |
| [tanstack.com](https://github.com/TanStack/tanstack.com) chat                                                             | 238        | 36.3 s | no change     |

Suites that load more code per test file gain more. A svelte.dev test file spends about 1 s loading modules, far more than running its tests. A tanstack.com chat test file loads only about 11 modules, so there is little to gain. On vinext integration, main finished under 76 s in only 4 of 24 runs (fastest 62 s); every prefetch run took 54–71 s. Test results were the same in every run.

Details:

- **Compatibility:** if the server doesn't send `staticImports`, the runner works as today. Older runners ignore the new field.
- **Changed files:** a prefetched module is used only by the import that fetched it, or by imports that started before the fetch. So an import never gets an old version of a module that changed after the import started. Dynamic imports are not prefetched.
- **Limit of 64:** without a limit, one module with 3,453 imports sent about 3,500 requests at once, and workerd dropped some. With the limit, the first page request on the svelte.dev dev server (one module has 1,244 imports) was 3% slower over 10 rounds, which is within noise.
- **Pre-transform:** the runner sends `prefetch: true`, and the environment then turns pre-transform off, since the runner already fetches those imports. The browser and runners that don't send the flag still use pre-transform.
- **Size:** the module runner bundle grows from 73 kB to 74 kB.

### Alternative

Pre-transform alone (#24094) helps when the runner is in the same process, but requests still go one by one, and it doesn't suit Vitest. vitest-dev/vitest#12149 (`experimental.lazyImports`, a draft) sends all static imports of a test file in one request. It is opt-in and Vitest only. This proposal works for every module runner and is on by default.

### Additional context

Questions:

1. Are `staticImports` and `prefetch` good names for the new `fetchModule` fields?
2. Should the limit of 64 be configurable?
3. Should prefetch turn off pre-transform by itself, or should that be an option?

Data and scripts: https://github.com/Dunqing/vite/tree/wip/module-runner-reuse-prototype-data/bench-data

Vitest data for the table above: [vinext](https://github.com/Dunqing/vite/tree/wip/vitest-prefetch-final-vinext), [svelte.dev](https://github.com/Dunqing/vite/tree/wip/vitest-prefetch-final-svelte.dev), [elk](https://github.com/Dunqing/vite/tree/wip/vitest-prefetch-final-elk), [react-router-website](https://github.com/Dunqing/vite/tree/wip/vitest-prefetch-final-react-router), [tanstack.com](https://github.com/Dunqing/vite/tree/wip/vitest-prefetch-final-tanstack)
