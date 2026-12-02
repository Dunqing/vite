import fs from 'node:fs'
import path from 'node:path'
import { pathToFileURL } from 'node:url'
import { Worker } from 'node:worker_threads'
const [viteDir, prefetchArg, out] = process.argv.slice(2)
const vite = await import(
  pathToFileURL(path.join(viteDir, 'dist/node/index.js')).href
)
const runnerUrl = pathToFileURL(
  path.join(viteDir, 'dist/node/module-runner.js'),
).href
const server = await vite.createServer({
  root: path.resolve('graph'),
  configFile: false,
  logLevel: 'silent',
  appType: 'custom',
  server: { middlewareMode: true, hmr: false, ws: false, watch: null },
  optimizeDeps: { noDiscovery: true, include: [] },
})
const env = server.environments.ssr
await env.transformRequest('/src/warm.ts')
const now = () => performance.timeOrigin + performance.now()
const fetches = []
const w = new Worker(new URL('./worker-rec.mjs', import.meta.url), {
  workerData: { runnerUrl, prefetch: prefetchArg === 'on' },
})
w.on('message', async (msg) => {
  if (msg.type !== 'invoke') return
  const res = await env.hot.handleInvoke(msg.data)
  w.postMessage({ type: 'reply', id: msg.id, res })
})
const done = await new Promise((resolve, reject) => {
  w.on('error', reject)
  w.on('message', (msg) => {
    if (msg.type === 'done') resolve(msg)
  })
  w.postMessage({ type: 'start', url: '/src/m0.ts' })
})
await w.terminate()
await server.close()
fs.writeFileSync(out, JSON.stringify(done))
console.log(
  out,
  (done.end - done.start).toFixed(1),
  'ms',
  done.fetches.length,
  'fetches',
  done.check,
)
