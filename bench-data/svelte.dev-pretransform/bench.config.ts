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
    let calls = 0
    const ids = new Set<string>()
    env.fetchModule = (id: string, importer?: string, options?: any) => {
      calls++
      ids.add(id)
      return orig(id, importer, options)
    }
    server.middlewares.use('/__bench', (_req, res) => {
      res.setHeader('content-type', 'application/json')
      res.end(
        JSON.stringify({ calls, unique: ids.size, ssrPreTransform: effective }),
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
