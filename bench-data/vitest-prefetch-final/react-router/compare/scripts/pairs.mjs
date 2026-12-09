// pairs.mjs <out/state>: paired per-round differences X-Y for wall (s) and load/import/fetch wait (ms/file), r1-r5
import fs from 'node:fs'
const out = process.argv[2]
const rows = fs
  .readFileSync(`${out}/results.jsonl`, 'utf8')
  .trim()
  .split('\n')
  .map(JSON.parse)
  .filter((r) => /^r\d+$/.test(r.label))
const m = {}
for (const r of rows) {
  const ph = JSON.parse(
      fs.readFileSync(`${out}/${r.label}-${r.side}.phase.json`, 'utf8'),
    ),
    n = ph.files.length
  m[`${r.side}${r.label}`] = {
    wall: r.wallMs / 1000,
    load: ph.total.load / n,
    imp: ph.total.import / n,
    fw: ph.total.transform / n,
    ok:
      r.exit === 0 &&
      r.files === '15 passed (15)' &&
      r.tests === '86 passed (86)',
  }
}
const f = (x) => (x >= 0 ? '+' : '') + x.toFixed(2)
for (const [x, y] of [
  ['A2', 'A'],
  ['B', 'A'],
  ['C', 'A'],
  ['D', 'A'],
  ['C', 'B'],
  ['D', 'B'],
])
  for (const k of ['wall', 'load', 'imp', 'fw']) {
    const d = [1, 2, 3, 4, 5].map((i) => m[`${x}r${i}`][k] - m[`${y}r${i}`][k])
    console.log(
      `${x}-${y} ${k}: ${d.map(f).join(', ')} | mean ${f(d.reduce((a, b) => a + b) / 5)}`,
    )
  }
console.log(
  'all ok:',
  Object.values(m).every((v) => v.ok),
)
