// summ.mjs <out dir> <suite>: per side, measured rounds (r*), wall / load / import / fetch wait per file / peak PSS / passed
import fs from 'node:fs'
const [out, suite] = process.argv.slice(2)
const mem = fs
  .readFileSync(`${out}/mem.jsonl`, 'utf8')
  .trim()
  .split('\n')
  .map(JSON.parse)
const sides = {}
for (const m of mem) {
  const [label, s, side] = m.label.split(' ')
  if (s !== suite || !label.startsWith('r')) continue
  const ph = JSON.parse(
    fs.readFileSync(`${out}/${label}-${s}-${side}.phase.json`, 'utf8'),
  )
  const log = fs.readFileSync(`${out}/${label}-${s}-${side}.log`, 'utf8')
  const tests =
    /^\s+Tests\s+(.*)$/m.exec(log.replace(/\x1b\[[0-9;]*m/g, ''))?.[1] ?? '?'
  const n = ph.files.length
  ;(sides[side] ??= []).push({
    round: label,
    wall: m.wallS,
    pss: m.peakPssMB,
    load: ph.total.load / n,
    imp: ph.total.import / n,
    fetch: ph.total.transform / n,
    tests,
  })
}
const mean = (a) => a.reduce((x, y) => x + y, 0) / a.length
console.log(
  `| side | runs | wall s mean (min-max) | load ms/file | import ms/file | fetch wait ms/file | peak PSS MB mean (min-max) | tests |`,
)
console.log('|---|---|---|---|---|---|---|---|')
for (const [side, rs] of Object.entries(sides)) {
  const w = rs.map((r) => r.wall),
    p = rs.map((r) => r.pss)
  console.log(
    `| ${side} | ${rs.length} | ${mean(w).toFixed(1)} (${Math.min(...w).toFixed(1)}-${Math.max(...w).toFixed(1)}) | ${mean(rs.map((r) => r.load)).toFixed(0)} | ${mean(rs.map((r) => r.imp)).toFixed(0)} | ${mean(rs.map((r) => r.fetch)).toFixed(0)} | ${mean(p).toFixed(0)} (${Math.min(...p)}-${Math.max(...p)}) | ${[...new Set(rs.map((r) => r.tests))].join('; ')} |`,
  )
}
// paired: per round, side minus mean(base, aa)
const rounds = {}
for (const [side, rs] of Object.entries(sides))
  for (const r of rs) (rounds[r.round] ??= {})[side] = r.wall
const diffs = {}
for (const [rd, v] of Object.entries(rounds)) {
  if (v.main == null || v.aa == null) continue
  const ctl = (v.main + v.aa) / 2
  for (const side of Object.keys(v))
    if (side !== 'main' && side !== 'aa')
      (diffs[side] ??= []).push((v[side] - ctl).toFixed(1))
  ;(diffs['aa-main'] ??= []).push((v.aa - v.main).toFixed(1))
}
for (const [k, d] of Object.entries(diffs))
  console.log(
    `paired ${k}: ${d.join(', ')} s; mean ${mean(d.map(Number)).toFixed(2)} s`,
  )
