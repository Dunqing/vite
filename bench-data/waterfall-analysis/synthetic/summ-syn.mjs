// node summ-syn.mjs <jsonl>: medians per side/config, and paired per-round ratios vs main with A/A spread
import fs from 'node:fs'
const rows = fs
  .readFileSync(process.argv[2], 'utf8')
  .trim()
  .split('\n')
  .map(JSON.parse)
  .filter((r) => !r.error)
const med = (a) => {
  const s = [...a].sort((x, y) => x - y)
  const n = s.length
  return n % 2 ? s[(n - 1) / 2] : (s[n / 2 - 1] + s[n / 2]) / 2
}
const key = (r) => `${r.kind} ${r.entries}${r.batch ? ' batch' : ''}`
const cfgs = [...new Set(rows.map(key))]
const sides = [...new Set(rows.map((r) => r.side))]
const checks = new Set(rows.map((r) => `${r.entries}:${r.check}`))
console.log(
  `rows ${rows.length}; distinct check values per entries: ${[...checks].join(' ')}`,
)
for (const cfg of cfgs) {
  console.log(
    `\n### ${cfg}\n\n| side | n | cold ms med (min-max) | cold/main med (min-max) | warm ms med (min-max) | warm/main med | local ms med | cold fetches med | warm fetches med |\n|---|---|---|---|---|---|---|---|---|`,
  )
  const byRound = (side) =>
    Object.fromEntries(
      rows
        .filter((r) => key(r) === cfg && r.side === side)
        .map((r) => [r.round, r]),
    )
  const main = byRound('main')
  for (const side of sides) {
    const rs = Object.values(byRound(side))
    if (!rs.length) continue
    const ratio = (m) =>
      rs.filter((r) => main[r.round]).map((r) => r[m] / main[r.round][m])
    const c = rs.map((r) => r.coldMs),
      w = rs.map((r) => r.warmMs),
      cr = ratio('coldMs'),
      wr = ratio('warmMs')
    console.log(
      `| ${side} | ${rs.length} | ${med(c)} (${Math.min(...c)}-${Math.max(...c)}) | ${med(cr).toFixed(3)} (${Math.min(...cr).toFixed(3)}-${Math.max(...cr).toFixed(3)}) | ${med(w)} (${Math.min(...w)}-${Math.max(...w)}) | ${med(wr).toFixed(3)} | ${med(rs.map((r) => r.localMs))} | ${med(rs.map((r) => r.coldFetches))} | ${med(rs.map((r) => r.warmFetches))} |`,
    )
  }
}
