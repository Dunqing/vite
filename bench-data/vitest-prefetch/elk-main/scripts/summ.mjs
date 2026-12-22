// summ.mjs <out/state dir>: per side over measured rounds (r*), plus paired per-round differences vs A
import fs from 'node:fs'
const out = process.argv[2]
const rows = fs
  .readFileSync(`${out}/results.jsonl`, 'utf8')
  .trim()
  .split('\n')
  .map(JSON.parse)
  .filter((r) => /^r\d+$/.test(r.label))
const sides = ['A', 'A2', 'B']
const keys = ['wall', 'load', 'import', 'fetch', 'env', 'tests']
const by = {}
for (const r of rows) {
  const ph = JSON.parse(
      fs.readFileSync(`${out}/${r.label}-${r.side}.phase.json`, 'utf8'),
    ),
    n = ph.files.length,
    t = ph.total
  ;(by[r.side] ??= {})[r.label] = {
    wall: r.wallMs / 1000,
    load: t.load / n,
    import: t.import / n,
    fetch: t.transform / n,
    env: t.env / n,
    tests: t.tests / n,
    res: `${r.files} / ${r.tests}`,
    sha: r.viteSha,
    exit: r.exit,
    retry: r.retryLines,
    n,
  }
}
const labels = [...new Set(rows.map((r) => r.label))].sort(
  (a, b) => +a.slice(1) - +b.slice(1),
)
const mean = (a) => a.reduce((x, y) => x + y, 0) / a.length
const f = (v, d) =>
  (v >= 0 && d !== 'abs' ? '+' : '') + v.toFixed(d === 2 || d === 'abs' ? 2 : 1)
let s = `rounds: ${labels.join(' ')}\n\n| side | vite | runs | wall s mean (min-max) | load ms/file | import ms/file | fetch wait ms/file | env ms/file | tests ms/file | exit codes | results |\n|---|---|---|---|---|---|---|---|---|---|---|\n`
for (const side of sides) {
  const v = labels.map((l) => by[side][l]),
    m = (k) => mean(v.map((x) => x[k]))
  s += `| ${side} | ${[...new Set(v.map((x) => x.sha))]} | ${v.length} | ${m('wall').toFixed(2)} (${Math.min(...v.map((x) => x.wall)).toFixed(2)}-${Math.max(...v.map((x) => x.wall)).toFixed(2)}) | ${m('load').toFixed(1)} | ${m('import').toFixed(1)} | ${m('fetch').toFixed(1)} | ${m('env').toFixed(1)} | ${m('tests').toFixed(1)} | ${[...new Set(v.map((x) => x.exit))]} | ${[...new Set(v.map((x) => x.res))].join('; ')} |\n`
}
s += `\nPaired per-round differences vs A (${labels.join(', ')}):\n\n| pair | ${keys.map((k) => `${k === 'wall' ? 'wall s' : k + ' ms/file'} per round | mean`).join(' | ')} |\n|---|${keys.map(() => '---|---').join('|')}|\n`
for (const side of ['A2', 'B']) {
  s +=
    `| ${side}-A | ` +
    keys
      .map((k) => {
        const d = labels.map((l) => by[side][l][k] - by.A[l][k])
        return `${d.map((x) => f(x, k === 'wall' ? 2 : 1)).join(', ')} | ${f(mean(d), k === 'wall' ? 2 : 1)}`
      })
      .join(' | ') +
    ' |\n'
}
fs.writeFileSync(`${out}/summary.md`, s)
console.log(s)
