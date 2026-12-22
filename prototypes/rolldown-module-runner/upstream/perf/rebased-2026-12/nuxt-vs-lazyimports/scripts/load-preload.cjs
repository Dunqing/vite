// Measures one Vitest fork's load window (setup + collect), the same way for every side. LOAD_DIR = output directory.
// LOAD_MODE=cpu: CPU profile of the window. LOAD_MODE=count: native files loaded, vm scripts, requests, bytes.
// In the main process: time of the module requests in the server (SRV), and with MAIN_CPU=1 a CPU profile.
const fs = require('node:fs')
const { LOAD_DIR, LOAD_MODE, MAIN_CPU } = process.env
const now = () => Number(process.hrtime.bigint() / 1000n) / 1000
if (LOAD_DIR && process.send && String(process.argv[1]).endsWith('forks.js')) {
  const R = { marks: {}, req: [], native: { start: 0 }, scripts: 0 }
  let inspector,
    on = false
  globalThis.__MARK = (k) => {
    if (k === 'start' && inspector) inspector.post('Profiler.start')
    R.marks[k] = now()
    on = k !== 'end'
    if (k === 'end') {
      if (inspector)
        inspector.post('Profiler.stop', (e, r) => {
          R.profile = r.profile
        })
      const r = globalThis.__vitestRolldownRunner
      if (r)
        R.runner = {
          factories: r.factories.size,
          run: [...r.moduleCache.keys()].filter((id) => r.factories.has(id))
            .length,
          externals: r.externals.size,
          errors: r.externalErrors.size,
        }
      R.v = globalThis.__V_RUN && { ...globalThis.__V_RUN }
    }
  }
  if (LOAD_MODE === 'cpu') {
    const { Session } = require('node:inspector')
    inspector = new Session()
    inspector.connect()
    inspector.post('Profiler.enable')
    inspector.post('Profiler.setSamplingInterval', { interval: 500 })
  }
  if (LOAD_MODE === 'count') {
    const { registerHooks } = require('node:module')
    R.files = []
    registerHooks({
      load(url, ctx, next) {
        if (on) R.files.push(url)
        return next(url, ctx)
      },
    })
  }
  const open = new Map(),
    send = process.send
  process.send = function (m, ...a) {
    if (m?.t === 'q' && m.i) open.set(m.i, [now(), m.m, on])
    return send.call(this, m, ...a)
  }
  process.on('message', (m) => {
    if (m?.type === 'run')
      R.file = m.context.files.map((f) => f.filepath).join()
    if (m?.t === 's' && open.has(m.i)) {
      const [t, name, inLoad] = open.get(m.i)
      open.delete(m.i)
      if (inLoad)
        R.req.push([
          name,
          t,
          now(),
          LOAD_MODE === 'count' ? (JSON.stringify(m.r)?.length ?? 0) : 0,
          LOAD_MODE === 'count' ? (m.r?.sourcemap?.length ?? 0) : 0,
          m.r?.modules?.length ?? 0,
        ])
    }
    if (m?.type === 'stop')
      fs.writeFileSync(`${LOAD_DIR}/w-${process.pid}.json`, JSON.stringify(R))
  })
} else if (
  LOAD_DIR &&
  !process.send &&
  /vitest/.test(String(process.argv[1]))
) {
  const L = []
  globalThis.__SRV = async (kind, what, f) => {
    const t = now()
    try {
      return await f()
    } finally {
      L.push([kind, what, t, now()])
    }
  }
  let s
  if (MAIN_CPU) {
    const { Session } = require('node:inspector')
    s = new Session()
    s.connect()
    s.post('Profiler.enable')
    s.post('Profiler.setSamplingInterval', { interval: 1000 })
    s.post('Profiler.start')
  }
  process.on('exit', () => {
    fs.writeFileSync(`${LOAD_DIR}/main.json`, JSON.stringify(L))
    if (s)
      s.post('Profiler.stop', (e, r) =>
        fs.writeFileSync(
          `${LOAD_DIR}/main.cpuprofile`,
          JSON.stringify(r.profile),
        ),
      )
  })
}
