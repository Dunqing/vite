// Summarize results.jsonl: median and min-max per side/page/cache.
import fs from 'node:fs'
const rows = fs
  .readFileSync(process.argv[2], 'utf8')
  .trim()
  .split('\n')
  .map(JSON.parse)
  .filter((r) => !r.error)
const med = (a) => {
  a = [...a].sort((x, y) => x - y)
  const n = a.length
  return n % 2 ? a[(n - 1) / 2] : (a[n / 2 - 1] + a[n / 2]) / 2
}
const f = (a) =>
  `${med(a).toFixed(0)} (${Math.min(...a).toFixed(0)}–${Math.max(...a).toFixed(0)})`
const groups = {}
for (const r of rows) (groups[`${r.page}|${r.cache}|${r.side}`] ??= []).push(r)
console.log(
  '| page | dep cache | side | n | cold first response ms | warm 2nd ms | warm 3rd ms | server ready ms | fetchModule calls (cold) | unique ids | statuses |',
)
console.log('|---|---|---|---|---|---|---|---|---|---|---|')
for (const k of Object.keys(groups).sort()) {
  const g = groups[k]
  const [page, cache, side] = k.split('|')
  const calls = [...new Set(g.map((r) => r.fetch_cold.calls))].sort().join('/')
  const uniq = [...new Set(g.map((r) => r.fetch_cold.unique))].join('/')
  const st = [...new Set(g.map((r) => r.status.join(',')))].join(' ')
  console.log(
    `| ${page} | ${cache} | ${side} | ${g.length} | ${f(g.map((r) => r.cold_ms))} | ${f(g.map((r) => r.warm_ms))} | ${f(g.map((r) => r.warm2_ms))} | ${f(g.map((r) => r.ready_ms))} | ${calls} | ${uniq} | ${st} |`,
  )
}
// paired per round: B/A and A2/A ratio of cold
const by = {}
for (const r of rows)
  by[`${r.round}|${r.page}|${r.cache}|${r.side}`] = r.cold_ms
console.log(
  '\n| page | dep cache | median B/A cold | median A2/A cold |\n|---|---|---|---|',
)
for (const pc of [...new Set(rows.map((r) => `${r.page}|${r.cache}`))].sort()) {
  const rs = [...new Set(rows.map((r) => r.round))]
  const ba = rs
    .map((x) => by[`${x}|${pc}|B`] / by[`${x}|${pc}|A`])
    .filter(Number.isFinite)
  const aa = rs
    .map((x) => by[`${x}|${pc}|A2`] / by[`${x}|${pc}|A`])
    .filter(Number.isFinite)
  const [p, c] = pc.split('|')
  console.log(`| ${p} | ${c} | ${med(ba).toFixed(3)} | ${med(aa).toFixed(3)} |`)
}
