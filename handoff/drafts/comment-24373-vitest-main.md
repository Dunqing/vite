I ran the Vitest tests again on Vitest main ([5570eb0](https://github.com/vitest-dev/vitest/commit/5570eb09c11554dc687b7687723964751cfc8842)). A lot changed since 4.1: the fs module cache is on by default, and main has two new features, prewarm and `fetchWarmModules`.

Vitest still drops `staticImports`, so I used a small Vitest patch to pass it through. Both sides used the same Vitest; only Vite was different. Time for the whole test suite (mean of 5 rounds):

| Suite                                                                                                                     | No cache     | With cache                 | Vitest 4.1 (no cache) |
| ------------------------------------------------------------------------------------------------------------------------- | ------------ | -------------------------- | --------------------- |
| [vinext template](https://github.com/LubomirGeorgiev/cloudflare-workers-nextjs-saas-template), integration (workerd pool) | 17% faster   | 15% faster                 | 17% faster            |
| [elk](https://github.com/elk-zone/elk)                                                                                    | 13% faster   | 7% faster (close to noise) | 12% faster            |
| [svelte.dev](https://github.com/sveltejs/svelte.dev)                                                                      | within noise | within noise               | 16% faster            |

svelte.dev doesn't gain anymore. In the node environment, Vitest main transforms the test file's imports early on the server (prewarm) and sends them in one request (`fetchWarmModules`). So there is almost nothing left to prefetch.

elk (Nuxt environment) and the workerd pool don't use prewarm, and there `fetchWarmModules` sends only about 2 modules. So prefetch still helps.

On vinext, main is sometimes fast and sometimes slow, so I ran 10 rounds without cache. In both the fast and the slow runs, prefetch was 9–13% faster. Test results were the same in every run.

Data: [vinext](https://github.com/Dunqing/vite/tree/wip/vitest-main-prefetch-vinext), [elk](https://github.com/Dunqing/vite/tree/wip/vitest-main-prefetch-elk), [svelte.dev](https://github.com/Dunqing/vite/tree/wip/vitest-main-prefetch-svelte.dev)
