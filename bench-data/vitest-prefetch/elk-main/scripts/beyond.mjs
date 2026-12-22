// beyond.mjs <out dir>: per metric, mean B-A, rounds with B<A, and rounds of B-A outside the A2-A range
import fs from 'node:fs'
for (const st of ['cold', 'warm']) {
  const out = `${process.argv[2]}/${st}`
  const rows = fs
    .readFileSync(`${out}/results.jsonl`, 'utf8')
    .trim()
    .split('\n')
    .map(JSON.parse)
    .filter((r) => /^r\d+$/.test(r.label))
  const by = {}
  for (const r of rows) {
    const p = JSON.parse(
        fs.readFileSync(`${out}/${r.label}-${r.side}.phase.json`, 'utf8'),
      ),
      n = p.files.length,
      t = p.total
    ;(by[r.side] ??= {})[r.label] = {
      wall: r.wallMs / 1000,
      load: t.load / n,
      import: t.import / n,
      fetch: t.transform / n,
      env: t.env / n,
      tests: t.tests / n,
    }
  }
  const L = Object.keys(by.A).sort()
  for (const k of Object.keys(by.A[L[0]])) {
    const aa = L.map((l) => by.A2[l][k] - by.A[l][k]),
      ba = L.map((l) => by.B[l][k] - by.A[l][k])
    const mean = (a) => a.reduce((x, y) => x + y, 0) / a.length
    const lo = Math.min(...aa),
      hi = Math.max(...aa),
      m = (s) => mean(L.map((l) => by[s][l][k]))
    console.log(
      st,
      k,
      'A',
      m('A').toFixed(2),
      'A2',
      m('A2').toFixed(2),
      'B',
      m('B').toFixed(2),
      'B-A',
      mean(ba).toFixed(2),
      `(${((100 * mean(ba)) / m('A')).toFixed(1)}%)`,
      'B<A',
      ba.filter((x) => x < 0).length,
      'outside A/A',
      ba.filter((x) => x < lo || x > hi).length,
      `A/A ${lo.toFixed(2)}..${hi.toFixed(2)}`,
    )
  }
}
