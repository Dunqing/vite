import path from 'node:path'
import { pathToFileURL } from 'node:url'
const [viteDir, root] = process.argv.slice(2)
const vite = await import(
  pathToFileURL(path.join(viteDir, 'dist/node/index.js')).href
)
const server = await vite.createServer({
  root,
  configFile: false,
  logLevel: 'silent',
  appType: 'custom',
  server: { middlewareMode: true, hmr: false, ws: false, watch: null },
  optimizeDeps: { noDiscovery: true, include: [] },
})
const env = server.environments.ssr
let fetches = 0
const orig = env.fetchModule.bind(env)
env.fetchModule = (...a) => {
  fetches++
  return orig(...a)
}
const t = performance.now()
const m = await server.ssrLoadModule('/src/entry.ts')
console.log(
  JSON.stringify({ coldMs: performance.now() - t, fetches, check: m.e0 }),
)
await server.close()
