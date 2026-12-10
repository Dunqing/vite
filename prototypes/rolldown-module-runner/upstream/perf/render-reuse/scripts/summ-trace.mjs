// summ-trace.mjs <log>: render cache + lock breakdown from RD_LOG=hmr_render_cache=debug,dev_lock=debug
import fs from 'node:fs'
const lines = fs.readFileSync(process.argv[2], 'utf8').split('\n')
const num = (l, k) => {
  const m = l.match(new RegExp(k + ': (\\d+)'))
  return m ? +m[1] : 0
}
const r = {
  payloads: 0,
  payloadHits: 0,
  modules: 0,
  misses: 0,
  renderUs: 0,
  maxBytes: 0,
  maxEntries: 0,
  evicted: 0,
  scans: 0,
  scanUs: 0,
}
const lock = {}
for (const l of lines) {
  if (l.includes('hmr_render_cache: render_payload')) {
    r.payloads++
    r.modules += num(l, 'modules')
    if (l.includes('payload_hit: true')) r.payloadHits++
    else {
      r.misses += num(l, 'misses')
      r.renderUs += num(l, 'render_us')
    }
    r.maxBytes = Math.max(r.maxBytes, num(l, 'bytes'))
    r.maxEntries = Math.max(r.maxEntries, num(l, 'entries'))
    r.evicted = Math.max(r.evicted, num(l, 'evicted'))
  } else if (l.includes('hmr_render_cache: scan')) {
    r.scans++
    r.scanUs += num(l, 'scan_us')
  } else if (l.includes('dev_lock: lock')) {
    const k = l.match(/kind: "(\w+)"/)[1]
    const o = (lock[k] ??= { n: 0, wait: 0, hold: 0, waits: [] })
    o.n++
    o.wait += num(l, 'wait_us')
    o.hold += num(l, 'hold_us')
    o.waits.push(num(l, 'wait_us'))
  }
}
const F = 306,
  ms = (us) => (us / 1000 / F).toFixed(1)
console.log(
  `payloads ${r.payloads} (payload-cache hits ${r.payloadHits}), factories ${r.modules}, misses ${r.misses} -> factory hit rate ${(100 * (1 - r.misses / (r.modules - 0))).toFixed(1)}% (payload hits count as hits)`,
)
console.log(
  `render (lookup+misses+join+map) ms/file ${ms(r.renderUs)}; scans ${r.scans}, scan ms/file ${ms(r.scanUs)}`,
)
console.log(
  `cache max entries ${r.maxEntries}, max est. bytes ${(r.maxBytes / 1048576).toFixed(1)} MB, evicted ${r.evicted}`,
)
for (const [k, o] of Object.entries(lock)) {
  o.waits.sort((a, b) => a - b)
  const p = (q) =>
    (o.waits[Math.floor(q * (o.waits.length - 1))] / 1000).toFixed(1)
  console.log(
    `lock ${k}: n ${o.n}, wait ms/file ${ms(o.wait)} (p50 ${p(0.5)} p90 ${p(0.9)} p99 ${p(0.99)}), hold ms/file ${ms(o.hold)}`,
  )
}
