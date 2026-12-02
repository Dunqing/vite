import { parentPort, workerData } from 'node:worker_threads'
const { ModuleRunner, ESModulesEvaluator, createNodeImportMeta } = await import(
  workerData.runnerUrl
)
const now = () => performance.timeOrigin + performance.now()
let id = 0
const pending = new Map()
const fetches = [],
  evals = []
parentPort.on('message', async (msg) => {
  if (msg.type === 'reply') {
    pending.get(msg.id)(msg.res)
    pending.delete(msg.id)
    return
  }
  if (msg.type !== 'start') return
  const base = new ESModulesEvaluator()
  const evaluator = {
    startOffset: base.startOffset,
    runExternalModule: (f) => base.runExternalModule(f),
    async runInlinedModule(ctx, code, mod) {
      const s = now()
      try {
        return await base.runInlinedModule(ctx, code, mod)
      } finally {
        evals.push({ id: mod.url, s, e: now() })
      }
    },
  }
  const runner = new ModuleRunner(
    {
      transport: {
        invoke: (data) =>
          new Promise((r) => {
            const s = now()
            const name = data?.data?.name
            const url = data?.data?.data?.[0]
            pending.set(++id, (res) => {
              if (name === 'fetchModule') fetches.push({ id: url, s, e: now() })
              r(res)
            })
            parentPort.postMessage({ type: 'invoke', id, data })
          }),
      },
      createImportMeta: createNodeImportMeta,
      hmr: false,
      prefetch: workerData.prefetch,
    },
    evaluator,
  )
  // builtins are fetched once up front; not part of the module waterfall
  await runner.import('data:text/javascript,export default 1')
  const start = now()
  const m = await runner.import(msg.url)
  const end = now()
  parentPort.postMessage({
    type: 'done',
    start,
    end,
    fetches,
    evals,
    check: m.v0,
  })
})
