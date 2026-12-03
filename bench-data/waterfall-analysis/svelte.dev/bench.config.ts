import type { Plugin } from 'vite'
// Wraps the app's vite.config.ts, counts SSR fetchModule calls, and with
// BENCH_SSR_PRETRANSFORM=1 sets environments.ssr.dev.preTransformRequests.
// Copied into apps/svelte.dev as bench.config.ts for each run.
import config from './vite.config.ts'

const pretransform = process.env.BENCH_SSR_PRETRANSFORM === '1'

const counter: Plugin = {
  name: 'bench-fetch-module-counter',
  configureServer(server) {
    const env = server.environments.ssr as any
    const effective = env.config.dev.preTransformRequests
    console.log(`[bench] ssr.dev.preTransformRequests=${effective}`)
    const orig = env.fetchModule.bind(env)
    let calls = 0,
      full = 0,
      cacheHits = 0,
      active = 0,
      busySince = 0,
      busy = 0,
      sum = 0
    const ids = new Set<string>()
    env.fetchModule = async (id: string, importer?: string, options?: any) => {
      calls++
      ids.add(id)
      const t = performance.now()
      if (active++ === 0) busySince = t
      try {
        const r = await orig(id, importer, options)
        if ('code' in r) full++
        else if ('cache' in r) cacheHits++
        return r
      } finally {
        const e = performance.now()
        sum += e - t
        if (--active === 0) busy += e - busySince
      }
    }
    server.middlewares.use('/__bench', (req, res) => {
      if (req.url?.startsWith('/reset')) {
        // drop every evaluated module, so the next request fetches and evaluates
        // all again with the server's transforms cached
        for (const r of [env.runner, (server as any)._ssrCompatModuleRunner])
          r?.evaluatedModules?.clear()
      }
      res.setHeader('content-type', 'application/json')
      res.end(
        JSON.stringify({
          calls,
          unique: ids.size,
          full,
          cacheHits,
          fetchSumMs: Math.round(sum),
          fetchBusyMs: Math.round(busy),
          ssrPreTransform: effective,
        }),
      )
    })
  },
}

export default {
  ...config,
  ...(pretransform && {
    environments: {
      ...config.environments,
      ssr: {
        ...config.environments?.ssr,
        dev: { ...config.environments?.ssr?.dev, preTransformRequests: true },
      },
    },
  }),
  plugins: [...(config.plugins ?? []), counter],
}
