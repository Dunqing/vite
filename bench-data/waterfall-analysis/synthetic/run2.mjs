import path from 'node:path'
import { pathToFileURL } from 'node:url'
// One measurement in a fresh process; adds an eval-only floor to run.mjs.
//   PRE=1 sets environments.ssr.dev.preTransformRequests.
//   node run2.mjs <vite package dir> <graph dir> <inproc|worker> [entries comma list]
// cold: first load on a fresh server; warm: a fresh runner, transforms cached;
// local: a fresh runner whose transport answers from the warm run's results
//   (no server work, no round trip): runner bookkeeping + evaluation.
import { Worker } from 'node:worker_threads'
const [viteDir, root, kind, entriesArg = 'entry'] = process.argv.slice(2)
const entries = entriesArg.split(',').map((e) => `/src/${e}.ts`)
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
let fetches = 0
const recorded = new Map()
let record = false
const orig = env.fetchModule.bind(env)
env.fetchModule = async (...a) => {
  fetches++
  const r = await orig(...a)
  if (record && 'code' in r) recorded.set(a[0], structuredClone(r))
  return r
}
const ms = (t) => Math.round(t)
async function inproc(local) {
  const runner = local
    ? new (await import(runnerUrl)).ModuleRunner(
        {
          transport: {
            invoke: async (data) => {
              if (data.data.name !== 'fetchModule')
                return env.hot.handleInvoke(data)
              const [url, importer, opts] = data.data.data
              const r = recorded.get(url)
              if (r)
                return {
                  result:
                    opts?.cached && local.seen.has(url)
                      ? { cache: true }
                      : (local.seen.add(url), structuredClone(r)),
                }
              return { result: await orig(url, importer, opts) }
            },
          },
          createImportMeta: (await import(runnerUrl)).createNodeImportMeta,
          hmr: false,
        },
        new (await import(runnerUrl)).ESModulesEvaluator(),
      )
    : vite.createServerModuleRunner(env, { hmr: false })
  const t = performance.now()
  const mods = await Promise.all(entries.map((e) => runner.import(e)))
  const r = {
    ms: performance.now() - t,
    check: mods.map((m) => m.e0 ?? m.v).join(','),
  }
  await runner.close()
  return r
}
function worker() {
  const batch = process.env.BATCH === '1'
  const w = new Worker(
    new URL(
      batch ? './worker-batch.mjs' : './worker-conc.mjs',
      import.meta.url,
    ),
    { workerData: { runnerUrl } },
  )
  let replies = []
  const flushReplies = () => {
    w.postMessage({ type: 'replyBatch', items: replies })
    replies = []
  }
  w.on('message', async (msg) => {
    if (msg.type === 'invokeBatch') {
      for (const [i, data] of msg.items)
        env.hot.handleInvoke(data).then((res) => {
          if (!replies.length) setImmediate(flushReplies)
          replies.push([i, res])
        })
      return
    }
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
    w.postMessage({ type: 'start', urls: entries, stagger: 0 })
  })
}
const run = kind === 'worker' ? () => worker() : () => inproc()
const out = {
  kind,
  pre: process.env.PRE === '1',
  batch: process.env.BATCH === '1',
  entries: entriesArg,
}
fetches = 0
const cold = await run()
out.coldMs = ms(cold.ms)
out.coldFetches = fetches
fetches = 0
record = true
const warm = await run()
record = false
out.warmMs = ms(warm.ms)
out.warmFetches = fetches
const local = await inproc({ seen: new Set() })
out.localMs = ms(local.ms)
out.check = warm.check
if (local.check !== warm.check) out.localMismatch = local.check
await server.close()
console.log(JSON.stringify(out))
