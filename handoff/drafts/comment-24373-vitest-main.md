I reran the Vitest numbers on Vitest main ([5570eb0](https://github.com/vitest-dev/vitest/commit/5570eb09c11554dc687b7687723964751cfc8842)), because a lot changed since 4.1: the fs module cache is on by default, and main adds `fetchWarmModules` and prewarming of each test file's imports.

Vitest still drops `staticImports` (in `getCachedResult`, the fs module cache and the `fetchWarmModules` snapshot), so I used a small Vitest patch that passes it through. Both sides used the same patched Vitest; only Vite was different. Whole suite time, mean of 5 rounds:

| Suite                                                                                                                     | Cold         | Warm (cache filled)   | Vitest 4.1 (cold) |
| ------------------------------------------------------------------------------------------------------------------------- | ------------ | --------------------- | ----------------- |
| [vinext template](https://github.com/LubomirGeorgiev/cloudflare-workers-nextjs-saas-template), integration (workerd pool) | 17% faster   | 15% faster            | 17% faster        |
| [elk](https://github.com/elk-zone/elk)                                                                                    | 13% faster   | 7% faster, near noise | 12% faster        |
| [svelte.dev](https://github.com/sveltejs/svelte.dev)                                                                      | within noise | within noise          | 16% faster        |

svelte.dev no longer gains. In the node environment, Vitest main prewarms the test file's imports on the server and sends the transformed modules in one `fetchWarmModules` request, so only about one fetch per test file is left. Prewarm doesn't run for elk (Nuxt environment) or the workerd pool, and there `fetchWarmModules` returned only about 2 modules per call, so prefetch still helps. On vinext, main's run time has a fast and a slow mode, so I ran 10 cold rounds; within each mode, prefetch was 9–13% faster. Test results were the same in every run.

So with Vitest main, prefetch helps mostly where Vitest's prewarm doesn't run, such as custom environments and the workerd pool, and in module runners outside Vitest.

Data: [vinext](https://github.com/Dunqing/vite/tree/wip/vitest-main-prefetch-vinext), [elk](https://github.com/Dunqing/vite/tree/wip/vitest-main-prefetch-elk), [svelte.dev](https://github.com/Dunqing/vite/tree/wip/vitest-main-prefetch-svelte.dev)
