import type { Plugin } from 'vite'
// Wraps the app's vite.config.ts and counts SSR fetchModule calls.
// Copied into apps/svelte.dev as bench.config.ts for each run.
import config from './vite.config.ts'

const counter: Plugin = {
  name: 'bench-fetch-module-counter',
  configureServer(server) {
    const env = server.environments.ssr as any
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
      res.end(JSON.stringify({ calls, unique: ids.size }))
    })
  },
}

export default { ...config, plugins: [...(config.plugins ?? []), counter] }
