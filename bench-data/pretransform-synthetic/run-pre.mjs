import path from 'node:path'
import { pathToFileURL } from 'node:url'
// One measurement in a fresh process.
//   node run.mjs <vite package dir> <graph dir> <inproc|worker> [prefetch on|off]
// cold: first load on a fresh server (transforms included);
// warm: a second, fresh runner on the same server (transforms cached).
// inproc: ssrLoadModule-style runner in the server process.
// worker: a ModuleRunner in a worker thread, fetchModule over postMessage (like Vitest).
import { Worker } from 'node:worker_threads'
const [viteDir, root, kind, prefetchArg = 'on'] = process.argv.slice(2)
const vite = await import(
  pathToFileURL(path.join(viteDir, 'dist/node/index.js')).href
)
const runnerUrl = pathToFileURL(
  path.join(viteDir, 'dist/node/module-runner.js'),
).href
const prefetch = prefetchArg !== 'off'
const server = await vite.createServer({
  root,
  configFile: false,
  logLevel: 'silent',
  appType: 'custom',
  server: { middlewareMode: true, hmr: false, ws: false, watch: null },
  optimizeDeps: { noDiscovery: true, include: [] },
  ...(process.env.PRE
    ? { environments: { ssr: { dev: { preTransformRequests: true } } } }
    : {}),
})
const env = server.environments.ssr
let fetches = 0
const orig = env.fetchModule.bind(env)
env.fetchModule = (...a) => {
  fetches++
  return orig(...a)
}

async function inproc() {
  const runner = vite.createServerModuleRunner(env, { hmr: false, prefetch })
  const t = performance.now()
  const m = await runner.import('/src/entry.ts')
  const ms = performance.now() - t
  await runner.close()
  return { ms, check: m.e0 }
}
function worker() {
  const w = new Worker(new URL('./worker.mjs', import.meta.url), {
    workerData: { runnerUrl, prefetch },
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
    w.postMessage({ type: 'start', url: '/src/entry.ts' })
  })
}
const run = kind === 'worker' ? worker : inproc
const out = { kind, prefetch }
fetches = 0
const cold = await run()
out.coldMs = cold.ms
out.coldFetches = fetches
fetches = 0
const warm = await run()
out.warmMs = warm.ms
out.warmFetches = fetches
out.check = warm.check
await server.close()
console.log(JSON.stringify(out))
