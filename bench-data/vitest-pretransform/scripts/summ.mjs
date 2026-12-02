// summ.mjs <out/suite dir>: per side over measured rounds (r*), and paired per-round differences vs A
import fs from 'node:fs'
const out = process.argv[2]
const rows = fs
  .readFileSync(`${out}/results.jsonl`, 'utf8')
  .trim()
  .split('\n')
  .map(JSON.parse)
  .filter((r) => /^r\d+$/.test(r.label))
const order = ['A', 'A2', 'P', 'B', 'BP']
const by = {}
for (const r of rows) {
  const ph = JSON.parse(
      fs.readFileSync(`${out}/${r.label}-${r.side}.phase.json`, 'utf8'),
    ),
    n = ph.files.length
  const tr = r.stats
    ? Object.values(r.stats.transforms).reduce((a, b) => a + b, 0)
    : NaN
  const ids = r.stats
    ? Object.values(r.stats.distinctIds).reduce((a, b) => a + b, 0)
    : NaN
  const pre = r.stats
    ? [
        ...new Set(
          r.stats.servers.map(
            (s) => `${s.server}/${Object.values(s.envs).every(Boolean)}`,
          ),
        ),
      ].join(',')
    : '?'
  ;(by[r.side] ??= {})[r.label] = {
    wall: r.wallMs / 1000,
    load: ph.total.load / n,
    imp: ph.total.import / n,
    fetch: ph.total.transform / n,
    env: ph.total.env / n,
    tests: ph.total.tests / n,
    tr,
    ids,
    pte: r.pretransformErrors,
    result: `${r.files} / ${r.tests}`,
    sha: r.viteSha,
    n,
    pre,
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
  `rounds: ${rounds.join(' ')}; files per run: ${[...new Set(rows.map((r) => r.files))].join(' | ')}\n`,
)
console.log(
  '| side | vite | pre-transform (server/all envs) | runs | wall s mean (min-max) | load ms/file | import ms/file | fetch wait ms/file | env ms/file | tests ms/file | transforms | distinct ids | Pre-transform error lines | results |',
)
console.log('|---|---|---|---|---|---|---|---|---|---|---|---|---|---|')
for (const s of sides) {
  const rs = rounds.map((l) => by[s][l]).filter(Boolean),
    w = rs.map((r) => r.wall),
    m = (k, d) => f(mean(rs.map((r) => r[k])), d)
  const rng = (k) => {
    const v = rs.map((r) => r[k])
    return Math.min(...v) === Math.max(...v)
      ? `${v[0]}`
      : `${f(mean(v), 0)} (${Math.min(...v)}-${Math.max(...v)})`
  }
  console.log(
    `| ${s} | ${[...new Set(rs.map((r) => r.sha))]} | ${[...new Set(rs.map((r) => r.pre))]} | ${rs.length} | ${f(mean(w), 2)} (${f(Math.min(...w), 2)}-${f(Math.max(...w), 2)}) | ${m('load', 0)} | ${m('imp')} | ${m('fetch')} | ${m('env', 0)} | ${m('tests', 0)} | ${rng('tr')} | ${rng('ids')} | ${rng('pte')} | ${[...new Set(rs.map((r) => r.result))].join('; ')} |`,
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
  ['tr', 'transforms', 0],
]
console.log(
  '| pair | ' +
    metrics.map(([, l]) => `${l} per round | mean`).join(' | ') +
    ' |',
)
console.log('|---|' + metrics.map(() => '---|---').join('|') + '|')
for (const s of ['A2', 'P', 'B', 'BP'].filter((s) => by[s])) {
  const cells = metrics.map(([k, , d]) => {
    const ds = rounds
      .filter((l) => by[s][l] && by.A[l])
      .map((l) => by[s][l][k] - by.A[l][k])
    return `${ds.map((x) => sg(x, d)).join(', ')} | ${sg(mean(ds), d)}`
  })
  console.log(`| ${s}-A | ${cells.join(' | ')} |`)
}
