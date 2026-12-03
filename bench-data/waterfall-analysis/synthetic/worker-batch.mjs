// worker-conc.mjs with invokes coalesced per microtask into one message
import { parentPort, workerData } from 'node:worker_threads'
const { ModuleRunner, ESModulesEvaluator, createNodeImportMeta } = await import(
  workerData.runnerUrl
)
let id = 0
const pending = new Map()
let queue = []
const flush = () => {
  parentPort.postMessage({ type: 'invokeBatch', items: queue })
  queue = []
}
parentPort.on('message', async (msg) => {
  if (msg.type === 'replyBatch') {
    for (const [i, res] of msg.items) {
      pending.get(i)(res)
      pending.delete(i)
    }
    return
  }
  if (msg.type !== 'start') return
  const runner = new ModuleRunner(
    {
      transport: {
        invoke: (data) =>
          new Promise((r) => {
            pending.set(++id, r)
            if (!queue.length) queueMicrotask(flush)
            queue.push([id, data])
          }),
      },
      createImportMeta: createNodeImportMeta,
      hmr: false,
    },
    new ESModulesEvaluator(),
  )
  const t = performance.now()
  const ms = await Promise.all(msg.urls.map((u) => runner.import(u)))
  parentPort.postMessage({
    type: 'done',
    ms: performance.now() - t,
    check: ms.map((m) => m.e0 ?? m.v).join(','),
  })
})
