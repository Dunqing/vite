// summ.mjs <out/state dir>: per side over measured rounds (r1..), and paired per-round differences vs A
import fs from 'node:fs'
const out = process.argv[2]
const rows = fs
  .readFileSync(`${out}/results.jsonl`, 'utf8')
  .trim()
  .split('\n')
  .map(JSON.parse)
  .filter((r) => /^r\d+$/.test(r.label))
const sides = ['A', 'A2', 'B']
const keys = ['load', 'import', 'transform', 'env', 'tests', 'fetches']
const names = {
  load: 'load',
  import: 'import',
  transform: 'fetch wait',
  env: 'env',
  tests: 'tests',
  fetches: 'fetch RPCs/file,',
}
const by = {}
for (const r of rows) {
  const ph = JSON.parse(
    fs.readFileSync(`${out}/${r.label}-${r.side}.phase.json`, 'utf8'),
  )
  const n = ph.files.length
  const m = { wall: r.wallMs / 1000, n }
  for (const k of keys) m[k] = ph.total[k] / n
  m.result = `${r.files} / ${r.tests}`
  m.failed = r.failed
  ;(by[r.side] ??= {})[r.label] = m
}
const labels = [...new Set(rows.map((r) => r.label))].sort(
  (a, b) => a.slice(1) - b.slice(1),
)
const mean = (a) => a.reduce((x, y) => x + y, 0) / a.length
const f = (x, d = 1) => x.toFixed(d)
const sg = (x, d = 1) => (x >= 0 ? '+' : '') + x.toFixed(d)
let s = `## ${out.split('/').pop()}\n\nrounds: ${labels.join(' ')}\n\n`
s += `| side | vite | runs | wall s mean (min-max) | load ms/file | import ms/file | fetch wait ms/file | env ms/file | tests ms/file | fetch RPCs/file | results (files / tests) |\n|---|---|---|---|---|---|---|---|---|---|---|\n`
const sha = { A: '7ef42b1', A2: '7ef42b1', B: '7dff772 + Vitest patch' }
for (const sd of sides) {
  const v = labels.map((l) => by[sd]?.[l]).filter(Boolean)
  const w = v.map((x) => x.wall)
  s += `| ${sd} | ${sha[sd]} | ${v.length} | ${f(mean(w), 2)} (${f(Math.min(...w), 2)}-${f(Math.max(...w), 2)}) | ${keys.map((k) => f(mean(v.map((x) => x[k])))).join(' | ')} | ${[...new Set(v.map((x) => x.result))].join('; ')} |\n`
}
s += `\nPaired per-round differences vs A (${labels.join(', ')}):\n\n| pair | ${['wall s', ...keys.map((k) => (k === 'fetches' ? 'fetch RPCs/file' : names[k] + ' ms/file'))].map((h) => `${h} per round | mean`).join(' | ')} |\n|---|${'---|---|'.repeat(1 + keys.length)}\n`
for (const sd of ['A2', 'B']) {
  const cols = []
  for (const k of ['wall', ...keys]) {
    const d = labels.map((l) => by[sd][l][k] - by.A[l][k])
    cols.push(
      d.map((x) => sg(x, k === 'wall' ? 2 : 1)).join(', '),
      sg(mean(d), k === 'wall' ? 2 : 1),
    )
  }
  s += `| ${sd}-A | ${cols.join(' | ')} |\n`
}
// beyond the A/A spread: rounds where B-A lies outside [min, max] of A2-A
const bey = {}
for (const k of ['wall', ...keys]) {
  const aa = labels.map((l) => by.A2[l][k] - by.A[l][k])
  const lo = Math.min(...aa),
    hi = Math.max(...aa)
  const ba = labels.map((l) => by.B[l][k] - by.A[l][k])
  bey[k] =
    `${ba.filter((x) => x < lo).length} below / ${ba.filter((x) => x > hi).length} above A2-A range [${sg(lo, 2)}, ${sg(hi, 2)}]`
}
s += `\nB-A rounds outside the A2-A range: ${Object.entries(bey)
  .map(([k, v]) => `${names[k] ?? k}: ${v}`)
  .join('; ')}\n`
const fails = new Set(rows.map((r) => r.failed))
s += `\nFailing tests (all runs): ${fails.size === 1 ? 'identical in every run: ' : 'DIFFER: '}${[...fails].join(' || ')}\n`
console.log(s)
