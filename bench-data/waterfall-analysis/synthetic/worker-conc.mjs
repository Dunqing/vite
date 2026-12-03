import { parentPort, workerData } from 'node:worker_threads'
const { ModuleRunner, ESModulesEvaluator, createNodeImportMeta } = await import(
  workerData.runnerUrl
)
let id = 0
const pending = new Map()
const sleep = (ms) => new Promise((r) => setTimeout(r, ms))
parentPort.on('message', async (msg) => {
  if (msg.type === 'reply') {
    pending.get(msg.id)(msg.res)
    pending.delete(msg.id)
    return
  }
  if (msg.type !== 'start') return
  const runner = new ModuleRunner(
    {
      transport: {
        invoke: (data) =>
          new Promise((r) => {
            pending.set(++id, r)
            parentPort.postMessage({ type: 'invoke', id, data })
          }),
      },
      createImportMeta: createNodeImportMeta,
      hmr: false,
    },
    new ESModulesEvaluator(),
  )
  const t = performance.now()
  const ms = await Promise.all(
    msg.urls.map(async (u, i) => {
      if (msg.stagger) await sleep(i * msg.stagger)
      return runner.import(u)
    }),
  )
  parentPort.postMessage({
    type: 'done',
    ms: performance.now() - t,
    check: ms.map((m) => m.e0 ?? m.v).join(','),
  })
})
