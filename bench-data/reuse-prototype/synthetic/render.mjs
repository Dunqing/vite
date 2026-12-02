// SSR render loop in one fresh process.
//   node render.mjs <vite package dir> <graph dir> <fresh|long> <renders>
// A fresh server; render 0 is cold (transforms included), then <renders>
// more renders of the same entry: `fresh` creates a new runner per render
// (each render loads the whole graph), `long` keeps one runner.
import path from 'node:path'
import { pathToFileURL } from 'node:url'
const [viteDir, root, mode, n = '20'] = process.argv.slice(2)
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
const make = () => vite.createServerModuleRunner(env, { hmr: false })
let runner = make()
const render = async () => {
  if (mode === 'fresh') {
    await runner.close()
    runner = make()
  }
  fetches = 0
  const t = performance.now()
  const m = await runner.import('/src/entry.ts')
  const html = `<div>${Object.values(m).join(',')}</div>`
  return { ms: performance.now() - t, fetches, len: html.length }
}
fetches = 0
const t0 = performance.now()
await runner.import('/src/entry.ts')
const out = { mode, coldMs: performance.now() - t0, coldFetches: fetches }
const ms = []
let f = 0
for (let i = 0; i < +n; i++) {
  const r = await render()
  ms.push(r.ms)
  f = r.fetches
}
out.renders = ms.length
out.totalMs = ms.reduce((a, b) => a + b, 0)
out.medianMs = [...ms].sort((a, b) => a - b)[ms.length >> 1]
out.fetchesPerRender = f
await runner.close()
await server.close()
console.log(JSON.stringify(out))
