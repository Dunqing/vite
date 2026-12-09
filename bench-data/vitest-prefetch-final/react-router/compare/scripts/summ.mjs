// summ.mjs <out/state dir>: per side over measured rounds (r*), and paired per-round differences vs A.
// Adapted from bench-data/vitest-pretransform/scripts/summ.mjs: no transform stats; adds setup and fetch RPCs per file.
import fs from 'node:fs'
const out = process.argv[2]
const rows = fs
  .readFileSync(`${out}/results.jsonl`, 'utf8')
  .trim()
  .split('\n')
  .map(JSON.parse)
  .filter((r) => /^r\d+$/.test(r.label))
const order = ['A', 'A2', 'B', 'C', 'D']
const by = {}
for (const r of rows) {
  const ph = JSON.parse(
      fs.readFileSync(`${out}/${r.label}-${r.side}.phase.json`, 'utf8'),
    ),
    n = ph.files.length
  ;(by[r.side] ??= {})[r.label] = {
    wall: r.wallMs / 1000,
    load: ph.total.load / n,
    imp: ph.total.import / n,
    fetch: ph.total.transform / n,
    setup: ph.total.setup / n,
    env: ph.total.env / n,
    tests: ph.total.tests / n,
    fetches: ph.total.fetches / n,
    result: `${r.files} / ${r.tests}`,
    sha: r.viteSha,
    exit: r.exit,
  }
}
const sides = order.filter((s) => by[s])
const rounds = [...new Set(rows.map((r) => r.label))].sort(
  (a, b) => a.slice(1) - b.slice(1),
)
const mean = (a) => a.reduce((x, y) => x + y, 0) / a.length
const f = (x, d = 1) => (Number.isNaN(x) ? '?' : x.toFixed(d))
const sg = (x, d = 1) => (x >= 0 ? '+' : '') + x.toFixed(d)
console.log(
  `rounds: ${rounds.join(' ')}; results per run: ${[...new Set(rows.map((r) => `${r.files} / ${r.tests}`))].join(' | ')}\n`,
)
console.log(
  '| side | vite | runs | wall s mean (min-max) | load ms/file | import ms/file | fetch wait ms/file | setup ms/file | env ms/file | tests ms/file | fetch RPCs/file | exit codes |',
)
console.log('|---|---|---|---|---|---|---|---|---|---|---|---|')
for (const s of sides) {
  const rs = rounds.map((l) => by[s][l]).filter(Boolean),
    w = rs.map((r) => r.wall),
    m = (k, d) => f(mean(rs.map((r) => r[k])), d)
  console.log(
    `| ${s} | ${[...new Set(rs.map((r) => r.sha))]} | ${rs.length} | ${f(mean(w), 2)} (${f(Math.min(...w), 2)}-${f(Math.max(...w), 2)}) | ${m('load')} | ${m('imp')} | ${m('fetch')} | ${m('setup')} | ${m('env')} | ${m('tests')} | ${m('fetches')} | ${[...new Set(rs.map((r) => r.exit))]} |`,
  )
}
console.log(
  '\nPaired per-round differences vs A (' + rounds.join(', ') + '):\n',
)
const metrics = [
  ['wall', 'wall s', 2],
  ['load', 'load ms/file', 1],
  ['imp', 'import ms/file', 1],
  ['fetch', 'fetch wait ms/file', 1],
]
console.log(
  '| pair | ' +
    metrics.map(([, l]) => `${l} per round | mean`).join(' | ') +
    ' |',
)
console.log('|---|' + metrics.map(() => '---|---').join('|') + '|')
for (const s of ['A2', 'B'].filter((s) => by[s])) {
  const cells = metrics.map(([k, , d]) => {
    const ds = rounds
      .filter((l) => by[s][l] && by.A[l])
      .map((l) => by[s][l][k] - by.A[l][k])
    return `${ds.map((x) => sg(x, d)).join(', ')} | ${sg(mean(ds), d)}`
  })
  console.log(`| ${s}-A | ${cells.join(' | ')} |`)
}
