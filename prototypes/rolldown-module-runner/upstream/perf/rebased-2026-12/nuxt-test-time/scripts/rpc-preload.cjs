// Log every worker→main request of a Vitest fork with its round-trip time, after the first test starts. RPC_OUT = file.
if (
  process.env.RPC_OUT &&
  process.send &&
  String(process.argv[1]).endsWith('forks.js')
) {
  const fs = require('node:fs'),
    t0 = performance.now(),
    open = new Map(),
    log = []
  const o = process.send
  process.send = function (m, ...a) {
    if (m?.t === 'q' && m.i)
      open.set(m.i, {
        t: performance.now() - t0,
        m: m.m,
        a: JSON.stringify(m.a, (k, v) =>
          typeof v === 'string' && v.length > 160 ? v.slice(0, 160) : v,
        )?.slice(0, 220),
      })
    return o.call(this, m, ...a)
  }
  process.on('message', (m) => {
    if (m?.t === 's') {
      const q = open.get(m.i)
      if (q)
        log.push({
          ...q,
          ms: performance.now() - t0 - q.t,
          bytes: JSON.stringify(m.r)?.length ?? 0,
        })
    }
    if (m?.type === 'stop')
      fs.writeFileSync(process.env.RPC_OUT, JSON.stringify(log))
  })
}
