import fs from 'node:fs'
const rows = fs.readFileSync(process.argv[2], 'utf8').trim().split('\n').map(JSON.parse).filter((r) => !r.error)
const med = (a) => { a = [...a].sort((x, y) => x - y); const m = a.length >> 1; return a.length % 2 ? a[m] : (a[m - 1] + a[m]) / 2 }
const mean = (a) => a.reduce((x, y) => x + y, 0) / a.length
const g = {}
for (const r of rows) (g[`${r.kind} ${r.variant}`] ??= []).push(r)
console.log('| kind | variant | n | cold ms median (min-max) | cold mean | cold fetches | warm ms median (min-max) | warm fetches |')
console.log('|---|---|---|---|---|---|---|---|')
for (const [k, rs] of Object.entries(g).sort()) {
  const c = rs.map((r) => r.coldMs), w = rs.map((r) => r.warmMs)
  const f = (a) => `${med(a).toFixed(0)} (${Math.min(...a).toFixed(0)}-${Math.max(...a).toFixed(0)})`
  console.log(`| ${k.split(' ')[0]} | ${k.split(' ')[1]} | ${rs.length} | ${f(c)} | ${mean(c).toFixed(0)} | ${med(rs.map((r) => r.coldFetches))} | ${f(w)} | ${med(rs.map((r) => r.warmFetches))} |`)
}
