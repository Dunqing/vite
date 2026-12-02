// summ.mjs <out dir>: per side over measured rounds (r*): wall, load/import/fetch wait per file, tests; paired per-round diffs vs A
import fs from 'node:fs'
const out = process.argv[2]
const rows = fs
  .readFileSync(`${out}/results.jsonl`, 'utf8')
  .trim()
  .split('\n')
  .map(JSON.parse)
  .filter((r) => r.label.startsWith('r'))
const sides = {}
for (const r of rows) {
  const ph = JSON.parse(
      fs.readFileSync(`${out}/${r.label}-${r.side}.phase.json`, 'utf8'),
    ),
    n = ph.files.length
  ;(sides[r.side] ??= []).push({
    round: r.label,
    wall: r.wallMs / 1000,
    load: ph.total.load / n,
    imp: ph.total.import / n,
    fetch: ph.total.transform / n,
    env: ph.total.env / n,
    tests: r.tests,
    sha: r.viteSha,
    exit: r.exit,
  })
}
const mean = (a) => a.reduce((x, y) => x + y, 0) / a.length
console.log(
  '| side | vite | runs | wall s mean (min-max) | load ms/file | import ms/file | fetch wait ms/file | env ms/file | tests |',
)
console.log('|---|---|---|---|---|---|---|---|---|')
for (const side of Object.keys(sides).sort()) {
  const rs = sides[side],
    w = rs.map((r) => r.wall)
  console.log(
    `| ${side} | ${[...new Set(rs.map((r) => r.sha))]} | ${rs.length} | ${mean(w).toFixed(2)} (${Math.min(...w).toFixed(2)}-${Math.max(...w).toFixed(2)}) | ${mean(rs.map((r) => r.load)).toFixed(0)} | ${mean(rs.map((r) => r.imp)).toFixed(1)} | ${mean(rs.map((r) => r.fetch)).toFixed(1)} | ${mean(rs.map((r) => r.env)).toFixed(0)} | ${[...new Set(rs.map((r) => r.tests))].join('; ')} |`,
  )
}
const by = {}
for (const [side, rs] of Object.entries(sides))
  for (const r of rs) (by[r.round] ??= {})[side] = r
for (const s of ['A2', 'B', 'C']) {
  if (!sides[s]) continue
  const rd = Object.keys(by)
    .sort()
    .filter((k) => by[k].A && by[k][s])
  for (const [m, name] of [
    ['wall', 'wall s'],
    ['imp', 'import ms/file'],
    ['fetch', 'fetch wait ms/file'],
  ]) {
    const d = rd.map((k) => by[k][s][m] - by[k].A[m])
    console.log(
      `paired ${s}-A ${name}: ${d.map((x) => x.toFixed(m === 'wall' ? 2 : 1)).join(', ')}; mean ${mean(d).toFixed(2)} (min ${Math.min(...d).toFixed(2)}, max ${Math.max(...d).toFixed(2)})`,
    )
  }
}
