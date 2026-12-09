Could this get a review? I measured it on real apps.

None of the apps below, and none of these frameworks, turns `preTransformRequests` on for SSR: SvelteKit, Nuxt, Nitro, Astro, React Router, TanStack Start, SolidStart, Qwik, Analog, Vike, Waku, vinext, `@cloudflare/vite-plugin`, `@vitejs/plugin-rsc`, RedwoodSDK and Hono's dev server. So in practice SSR dev runs with it off.

First page request time (the first page request after `vite dev` reports ready, with dependencies already optimized, until the full HTML arrives), on / off. Each app on its own Vite (8.0.8–8.4.0), median of 5 rounds, with a second "off" run as the noise check. Two values are two pages.

| App                                              | Server code runs in | On / off                |
| ------------------------------------------------ | ------------------- | ----------------------- |
| vinext (cloudflare-workers-nextjs-saas-template) | workerd             | 0.72 (5 s faster)       |
| tanstack.com                                     | workerd             | 0.80 (6 s faster), 0.81 |
| svelte.dev¹                                      | Node, in process    | 0.68–0.77               |
| solid-docs                                       | Nitro worker        | 0.74, 0.76              |
| withastro/docs                                   | Node, in process    | 0.83, 0.83              |
| elk (Nuxt)                                       | Nuxt's own runner   | within noise            |
| react-router-website (~70 server modules)        | Node, in process    | within noise            |

¹ On Vite main with `environments.ssr.dev.preTransformRequests: true`; 2 pages, each with a fresh and a kept dependency cache.

Costs:

- Peak memory up to +10%.
- Astro's server is ready 13% later: startup transforms now pull in their imports.
- SolidStart transforms 2 client-only modules it doesn't need.

No pre-transform errors on any app. Vitest forces the option off, so tests are unaffected. The biggest gains are in workerd, which this PR covers by also enabling it for custom environments.

Data and scripts: https://github.com/Dunqing/vite/tree/wip/module-runner-reuse-prototype-data/bench-data/framework-pretransform
