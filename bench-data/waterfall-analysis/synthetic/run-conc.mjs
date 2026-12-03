import path from 'node:path'
import { pathToFileURL } from 'node:url'
// Concurrent imports sharing a subgraph (like SvelteKit importing layout and page nodes at once).
//   node run-conc.mjs <vite package dir> <graph dir> <inproc|worker> <entries comma list> [stagger ms]
import { Worker } from 'node:worker_threads'
const [viteDir, root, kind, entriesArg, staggerArg = '0'] =
  process.argv.slice(2)
const entries = entriesArg.split(',').map((e) => `/src/${e}.ts`)
const stagger = Number(staggerArg)
const vite = await import(
  pathToFileURL(path.join(viteDir, 'dist/node/index.js')).href
)
const runnerUrl = pathToFileURL(
  path.join(viteDir, 'dist/node/module-runner.js'),
).href
const server = await vite.createServer({
  root,
  configFile: false,
  logLevel: 'silent',
  appType: 'custom',
  server: { middlewareMode: true, hmr: false, ws: false, watch: null },
  optimizeDeps: { noDiscovery: true, include: [] },
  environments: {
    ssr: { dev: { preTransformRequests: process.env.PRE === '1' } },
  },
})
const env = server.environments.ssr
let fetches = 0,
  full = 0
const ids = new Map()
const orig = env.fetchModule.bind(env)
env.fetchModule = async (...a) => {
  fetches++
  const r = await orig(...a)
  if ('code' in r) {
    full++
    ids.set(a[0], (ids.get(a[0]) || 0) + 1)
  }
  return r
}
const sleep = (ms) => new Promise((r) => setTimeout(r, ms))
async function inproc() {
  const runner = vite.createServerModuleRunner(env, { hmr: false })
  const t = performance.now()
  const ms = await Promise.all(
    entries.map(async (e, i) => {
      if (stagger) await sleep(i * stagger)
      return runner.import(e)
    }),
  )
  const r = { ms: performance.now() - t, check: ms.map((m) => m.v).join(',') }
  await runner.close()
  return r
}
function worker() {
  const w = new Worker(new URL('./worker-conc.mjs', import.meta.url), {
    workerData: { runnerUrl },
  })
  w.on('message', async (msg) => {
    if (msg.type !== 'invoke') return
    const res = await env.hot.handleInvoke(msg.data)
    w.postMessage({ type: 'reply', id: msg.id, res })
  })
  return new Promise((resolve, reject) => {
    w.on('error', reject)
    w.on('message', (msg) => {
      if (msg.type === 'done') {
        w.terminate()
        resolve(msg)
      }
    })
    w.postMessage({ type: 'start', urls: entries, stagger })
  })
}
const run = kind === 'worker' ? worker : inproc
const out = { kind, entries: entriesArg, stagger }
fetches = 0
full = 0
ids.clear()
const cold = await run()
out.coldMs = Math.round(cold.ms)
out.coldFetches = fetches
out.coldFull = full
out.coldUnique = ids.size
fetches = 0
full = 0
ids.clear()
const warm = await run()
out.warmMs = Math.round(warm.ms)
out.warmFetches = fetches
out.warmFull = full
out.check = warm.check
await server.close()
console.log(JSON.stringify(out))
