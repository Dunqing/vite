import fs from 'node:fs'
const rows = fs
  .readFileSync(process.argv[2], 'utf8')
  .trim()
  .split('\n')
  .map(JSON.parse)
  .filter((r) => !r.error)
const med = (a) => {
  a = [...a].sort((x, y) => x - y)
  const m = a.length >> 1
  return a.length % 2 ? a[m] : (a[m - 1] + a[m]) / 2
}
const f = (a, d = 0) =>
  `${med(a).toFixed(d)} (${Math.min(...a).toFixed(d)}-${Math.max(...a).toFixed(d)})`
const g = {}
for (const r of rows) (g[`${r.mode} ${r.variant}`] ??= []).push(r)
console.log(
  '| mode | side | n | cold ms median (min-max) | cold fetches | 20 renders total ms median (min-max) | per-render ms median | fetches per render |',
)
console.log('|---|---|---|---|---|---|---|---|')
for (const [k, rs] of Object.entries(g).sort()) {
  const [mode, side] = k.split(' ')
  console.log(
    `| ${mode} | ${side} | ${rs.length} | ${f(rs.map((r) => r.coldMs))} | ${med(rs.map((r) => r.coldFetches))} | ${f(
      rs.map((r) => r.totalMs),
      mode === 'long' ? 2 : 0,
    )} | ${med(rs.map((r) => r.medianMs)).toFixed(mode === 'long' ? 3 : 1)} | ${med(rs.map((r) => r.fetchesPerRender))} |`,
  )
}
