import { parentPort, workerData } from 'node:worker_threads'
const { ModuleRunner, ESModulesEvaluator, createNodeImportMeta } = await import(workerData.runnerUrl)
let id = 0
const pending = new Map()
parentPort.on('message', async (msg) => {
  if (msg.type === 'reply') { pending.get(msg.id)(msg.res); pending.delete(msg.id); return }
  if (msg.type !== 'start') return
  const runner = new ModuleRunner({
    transport: { invoke: (data) => new Promise((r) => { pending.set(++id, r); parentPort.postMessage({ type: 'invoke', id, data }) }) },
    createImportMeta: createNodeImportMeta, hmr: false, prefetch: workerData.prefetch,
  }, new ESModulesEvaluator())
  const t = performance.now()
  const m = await runner.import(msg.url)
  parentPort.postMessage({ type: 'done', ms: performance.now() - t, check: m.e0 })
})
