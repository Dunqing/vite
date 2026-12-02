import type { Plugin } from 'vite'
// Diagnostic: like bench.config.ts, but records every SSR fetchModule call
// (url, cached flag) for /__bench_calls.
import config from './vite.config.ts'

const counter: Plugin = {
  name: 'bench-fetch-module-log',
  configureServer(server) {
    const env = server.environments.ssr as any
    const orig = env.fetchModule.bind(env)
    const calls: [string, boolean][] = []
    env.fetchModule = (id: string, importer?: string, options?: any) => {
      calls.push([id, !!options?.cached])
      return orig(id, importer, options)
    }
    server.middlewares.use('/__bench', (_req, res) => {
      res.setHeader('content-type', 'application/json')
      res.end(
        JSON.stringify({
          calls: calls.length,
          unique: new Set(calls.map((c) => c[0])).size,
          log: calls,
        }),
      )
    })
  },
}

export default { ...config, plugins: [...(config.plugins ?? []), counter] }
