// summ.mjs <runs dir>: table per side and paired per-round differences vs C (wall s, load ms/file, import ms/file)
// from results.jsonl and <label>-<side>.phase.json. r0 (warm-up) is excluded.
import fs from 'node:fs'
const dir = process.argv[2]
const rows = fs
  .readFileSync(`${dir}/results.jsonl`, 'utf8')
  .trim()
  .split('\n')
  .map(JSON.parse)
  .filter((r) => r.label !== 'r0' && /^r\d+$/.test(r.label))
const ph = (r) => {
  try {
    const p = JSON.parse(
      fs.readFileSync(`${dir}/${r.label}-${r.side}.phase.json`, 'utf8'),
    )
    const n = p.files.length
    return {
      load: p.total.load / n,
      import: p.total.import / n,
      fetch: p.total.transform / n,
      tests: p.total.tests / n,
    }
  } catch {
    return {}
  }
}
const sides = [...new Set(rows.map((r) => r.side))]
const labels = [...new Set(rows.map((r) => r.label))].sort()
const get = (s, l) => rows.find((r) => r.side === s && r.label === l)
const f = (x, d = 1) => (x == null || Number.isNaN(x) ? '-' : x.toFixed(d))
const mean = (a) => a.reduce((x, y) => x + y, 0) / a.length
console.log(`rounds: ${labels.join(' ')}\n`)
console.log(
  '| side | runs | wall s mean (min-max) | load ms/file | import ms/file | fetch wait ms/file | tests ms/file | main-process peak RSS MB mean (min-max) | results (files / tests) |',
)
console.log('| --- | --- | --- | --- | --- | --- | --- | --- | --- |')
for (const s of sides) {
  const rs = rows.filter((r) => r.side === s)
  const w = rs.map((r) => r.wallMs / 1000),
    p = rs.map(ph)
  const res = [...new Set(rs.map((r) => `${r.files} / ${r.tests}`))].join('; ')
  console.log(
    `| ${s} | ${rs.length} | ${f(mean(w), 2)} (${f(Math.min(...w), 2)}-${f(Math.max(...w), 2)}) | ${f(mean(p.map((x) => x.load)), 0)} | ${f(mean(p.map((x) => x.import)))} | ${f(mean(p.map((x) => x.fetch)))} | ${f(mean(p.map((x) => x.tests)), 0)} | ${f(mean(rs.map((r) => r.peakRssKB / 1024)), 0)} (${f(Math.min(...rs.map((r) => r.peakRssKB / 1024)), 0)}-${f(Math.max(...rs.map((r) => r.peakRssKB / 1024)), 0)}) | ${res} |`,
  )
}
console.log(`\nPaired per-round differences vs C (${labels.join(', ')}):\n`)
console.log(
  '| pair | wall s per round | mean | load ms/file per round | mean |',
)
console.log('| --- | --- | --- | --- | --- |')
const pairs = sides.filter((s) => s !== 'C').map((s) => [s, 'C'])
if (sides.includes('N') && sides.includes('P')) pairs.push(['N', 'P'])
if (sides.includes('V') && sides.includes('P')) pairs.push(['V', 'P'])
if (sides.includes('N') && sides.includes('V')) pairs.push(['N', 'V'])
if (sides.includes('N') && sides.includes('Nprev')) pairs.push(['N', 'Nprev'])
for (const [a, b] of pairs) {
  const dw = [],
    dl = []
  for (const l of labels) {
    const x = get(a, l),
      y = get(b, l)
    if (!x || !y) continue
    dw.push((x.wallMs - y.wallMs) / 1000)
    dl.push(ph(x).load - ph(y).load)
  }
  const sg = (v, d) => (v >= 0 ? '+' : '') + f(v, d)
  console.log(
    `| ${a}−${b} | ${dw.map((v) => sg(v, 2)).join(', ')} | ${sg(mean(dw), 2)} | ${dl.map((v) => sg(v, 0)).join(', ')} | ${sg(mean(dl), 0)} |`,
  )
}
