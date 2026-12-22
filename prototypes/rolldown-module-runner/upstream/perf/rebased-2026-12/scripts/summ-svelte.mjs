// summ-svelte.mjs <runs dir>: per side, wall (sum of the 3 projects), load / import / fetch wait per test
// file over all 3 projects, and paired per-round differences. r0 (warm-up) is excluded.
// Also: files-passed-everywhere.txt-style check with --passing <out file> (files passing on every run of every side).
import fs from 'node:fs'
const [dir, flag, passOut] = process.argv.slice(2)
const all = fs
  .readFileSync(`${dir}/results.jsonl`, 'utf8')
  .trim()
  .split('\n')
  .map(JSON.parse)
const phases = (r) =>
  r.pkgs.flatMap((p) => {
    try {
      return JSON.parse(
        fs.readFileSync(
          `${dir}/${r.label}-${r.side}-${p.pkg}.phase.json`,
          'utf8',
        ),
      ).files
    } catch {
      return []
    }
  })
if (flag === '--passing') {
  // files that passed in every listed run of every side (paths relative to the app)
  const appRoot = '/home/user/w/app/'
  const sets = all.map((r) => {
    const ok = new Set()
    for (const f of phases(r))
      if (f.state === 'pass') ok.add(f.file.replace(appRoot, ''))
    return { r, ok }
  })
  const allFiles = new Set(
    all.flatMap((r) => phases(r).map((f) => f.file.replace(appRoot, ''))),
  )
  const pass = [...allFiles]
    .filter((f) => sets.every((s) => s.ok.has(f)))
    .sort()
  for (const f of [...allFiles].sort())
    if (!pass.includes(f))
      console.log(
        'excluded',
        f,
        sets
          .filter((s) => !s.ok.has(f))
          .map((s) => `${s.r.label}-${s.r.side}`)
          .join(' '),
      )
  fs.writeFileSync(passOut, pass.join('\n') + '\n')
  console.log(
    `${pass.length} of ${allFiles.size} files pass everywhere -> ${passOut}`,
  )
  process.exit(0)
}
const rows = all.filter((r) => /^r[1-9]\d*$/.test(r.label))
const ph = (r) => {
  const fs_ = phases(r)
  const n = fs_.length
  const sum = (k) => fs_.reduce((a, f) => a + (f[k] ?? 0), 0) / n
  return {
    n,
    load: sum('load'),
    import: sum('import'),
    fetch: sum('transform'),
    tests: sum('tests'),
  }
}
const sides = [...new Set(rows.map((r) => r.side))]
const labels = [...new Set(rows.map((r) => r.label))].sort()
const get = (s, l) => rows.find((r) => r.side === s && r.label === l)
const f = (x, d = 1) => (x == null || Number.isNaN(x) ? '-' : x.toFixed(d))
const mean = (a) => a.reduce((x, y) => x + y, 0) / a.length
const sg = (v, d) => (v >= 0 ? '+' : '') + f(v, d)
console.log(`rounds: ${labels.join(' ')}\n`)
console.log(
  '| side | runs | files/run | wall s mean (min–max) | load ms/file | import ms/file | fetch wait ms/file | tests ms/file | results per project (files / tests) |',
)
console.log('| --- | --- | --- | --- | --- | --- | --- | --- | --- |')
for (const s of sides) {
  const rs = rows.filter((r) => r.side === s)
  const w = rs.map((r) => r.wallMs / 1000),
    p = rs.map(ph)
  const res = [
    ...new Set(
      rs.map((r) =>
        r.pkgs.map((k) => `${k.pkg}: ${k.files} / ${k.tests}`).join('; '),
      ),
    ),
  ].join(' ‖ ')
  console.log(
    `| ${s} | ${rs.length} | ${[...new Set(p.map((x) => x.n))].join('/')} | ${f(mean(w), 2)} (${f(Math.min(...w), 2)}–${f(Math.max(...w), 2)}) | ${f(mean(p.map((x) => x.load)), 0)} | ${f(mean(p.map((x) => x.import)), 0)} | ${f(mean(p.map((x) => x.fetch)), 0)} | ${f(mean(p.map((x) => x.tests)), 0)} | ${res} |`,
  )
}
console.log(`\nPaired per-round differences (${labels.join(', ')}):\n`)
console.log(
  '| pair | wall s per round | mean | load ms/file per round | mean | fetch wait ms/file per round | mean |',
)
console.log('| --- | --- | --- | --- | --- | --- | --- |')
const pairs = sides.filter((s) => s !== 'C').map((s) => [s, 'C'])
for (const [a, b] of [
  ['V', 'P'],
  ['N', 'V'],
  ['N', 'Nprev'],
  ['N', 'P'],
])
  if (sides.includes(a) && sides.includes(b)) pairs.push([a, b])
for (const [a, b] of pairs) {
  const dw = [],
    dl = [],
    df = []
  for (const l of labels) {
    const x = get(a, l),
      y = get(b, l)
    if (!x || !y) continue
    dw.push((x.wallMs - y.wallMs) / 1000)
    dl.push(ph(x).load - ph(y).load)
    df.push(ph(x).fetch - ph(y).fetch)
  }
  console.log(
    `| ${a}−${b} | ${dw.map((v) => sg(v, 2)).join(', ')} | ${sg(mean(dw), 2)} | ${dl.map((v) => sg(v, 0)).join(', ')} | ${sg(mean(dl), 0)} | ${df.map((v) => sg(v, 0)).join(', ')} | ${sg(mean(df), 0)} |`,
  )
}
