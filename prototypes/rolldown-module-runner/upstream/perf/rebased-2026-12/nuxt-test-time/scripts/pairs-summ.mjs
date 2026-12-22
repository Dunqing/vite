// pairs-summ.mjs <runs dir> [side A] [side B]: paired B−A differences with standard errors (wall, load, tests, other
// phases, RSS), split by run order, and per-file test time differences.
import fs from 'node:fs'
const [dir, A = 'C', B = 'N'] = process.argv.slice(2)
const rows = fs
  .readFileSync(`${dir}/results.jsonl`, 'utf8')
  .trim()
  .split('\n')
  .map(JSON.parse)
const pairs = [...new Set(rows.map((r) => r.label))].filter((l) =>
  /^p\d+$/.test(l),
)
const phase = (l, s) =>
  JSON.parse(fs.readFileSync(`${dir}/${l}-${s}.phase.json`, 'utf8'))
const mean = (a) => a.reduce((x, y) => x + y, 0) / a.length
const sd = (a) =>
  Math.sqrt(a.reduce((x, y) => x + (y - mean(a)) ** 2, 0) / (a.length - 1))
const f1 = (x, d) => x.toFixed(d)
const get = {
  'wall s': [
    2,
    (l, s) => rows.find((r) => r.label === l && r.side === s).wallMs / 1000,
  ],
  'load ms/file': [
    1,
    (l, s) => {
      const p = phase(l, s)
      return p.total.load / p.files.length
    },
  ],
  'tests ms/file': [
    1,
    (l, s) => {
      const p = phase(l, s)
      return p.total.tests / p.files.length
    },
  ],
  'load + tests ms/file': [
    1,
    (l, s) => {
      const p = phase(l, s)
      return (p.total.load + p.total.tests) / p.files.length
    },
  ],
  'peak RSS MB': [
    0,
    (l, s) => rows.find((r) => r.label === l && r.side === s).peakRssKB / 1024,
  ],
}
console.log(`pairs: ${pairs.length} (odd: ${A} first, even: ${B} first)\n`)
console.log(
  `| metric | ${A} mean | ${B} mean | ${B}−${A} mean | SE | t | ${B} higher in | ${A} first | ${B} first | per pair |\n| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |`,
)
for (const [name, [d, g]] of Object.entries(get)) {
  const a = pairs.map((l) => g(l, A)),
    b = pairs.map((l) => g(l, B)),
    x = a.map((v, i) => b[i] - v)
  const se = sd(x) / Math.sqrt(x.length)
  console.log(
    `| ${name} | ${f1(mean(a), d)} | ${f1(mean(b), d)} | ${f1(mean(x), d)} | ${f1(se, d)} | ${f1(mean(x) / se, 1)} | ${x.filter((v) => v > 0).length}/${x.length} | ${f1(mean(x.filter((_, i) => i % 2 === 0)), d)} | ${f1(mean(x.filter((_, i) => i % 2)), d)} | ${x.map((v) => f1(v, d)).join(', ')} |`,
  )
}
const per = new Map()
pairs.forEach((l, i) => {
  for (const [s, k] of [
    [A, 0],
    [B, 1],
  ])
    for (const f of phase(l, s).files) {
      if (!per.has(f.file))
        per.set(
          f.file,
          pairs.map(() => []),
        )
      per.get(f.file)[i][k] = f.tests
    }
})
const files = [...per].map(([file, v]) => {
  const x = v.map(([a, b]) => b - a)
  return {
    file: file.replace(/^.*\/w\/nuxt\//, ''),
    a: mean(v.map((p) => p[0])),
    d: mean(x),
    se: sd(x) / Math.sqrt(x.length),
  }
})
const cnt = (p) => files.filter(p).length
console.log(
  `\nTest time per file, mean over the pairs: ${B} slower in ${cnt((f) => f.d > 0)} of ${files.length} files; ` +
    `${cnt((f) => f.d > 2.2 * f.se)} slower and ${cnt((f) => f.d < -2.2 * f.se)} faster beyond 2.2 SE of the file's own pairs.`,
)
files.sort((x, y) => y.d - x.d)
console.log(
  `\n| file | ${A} ms | ${B}−${A} ms | SE |\n| --- | --- | --- | --- |`,
)
for (const f of [...files.slice(0, 20), ...files.slice(-6)])
  console.log(`| ${f.file} | ${f1(f.a, 0)} | ${f1(f.d, 0)} | ${f1(f.se, 0)} |`)
