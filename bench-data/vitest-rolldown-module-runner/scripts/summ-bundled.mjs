// summ-bundled.mjs <out dir>: per-side means and per-round paired differences vs C (rounds r1..r5)
import fs from 'node:fs'
const dir = process.argv[2]
const runs = fs
  .readFileSync(`${dir}/results.jsonl`, 'utf8')
  .trim()
  .split('\n')
  .map(JSON.parse)
  .filter((r) => r.label !== 'r0')
const pkgs = ['svelte.dev', 'repl', 'site-kit']
const load = (label, side) => {
  let t = 0,
    n = 0
  const per = {}
  for (const p of pkgs) {
    const j = JSON.parse(
      fs.readFileSync(`${dir}/${label}-${side}-${p}.phase.json`),
    )
    t += j.total.load
    n += j.files.length
    per[p] = j.total.load / j.files.length
  }
  return { all: t / n, per }
}
const rounds = [...new Set(runs.map((r) => r.label))]
const get = (l, s) => runs.find((r) => r.label === l && r.side === s)
const fmt = (x, d = 0) => x.toFixed(d)
console.log(
  '| side | wall s mean (min–max) | load ms/file | svelte.dev | repl | site-kit | tests (svelte.dev; repl; site-kit) |\n| --- | --- | --- | --- | --- | --- | --- |',
)
const sides = [...new Set(runs.map((r) => r.side))]
for (const s of sides) {
  const w = rounds.map((l) => get(l, s).wallMs / 1000),
    L = rounds.map((l) => load(l, s))
  const m = (a) => a.reduce((x, y) => x + y, 0) / a.length
  console.log(
    `| ${s} | ${fmt(m(w), 2)} (${fmt(Math.min(...w), 2)}–${fmt(Math.max(...w), 2)}) | ${fmt(m(L.map((x) => x.all)))} | ${pkgs.map((p) => fmt(m(L.map((x) => x.per[p])))).join(' | ')} | ${get(
      rounds[0],
      s,
    )
      .pkgs.map((p) => p.tests)
      .join('; ')} |`,
  )
}
console.log(
  '\n| pair | wall s per round | mean | load ms/file per round | mean |\n| --- | --- | --- | --- | --- |',
)
for (const s of sides.filter((x) => x !== 'C')) {
  const dw = rounds.map((l) => (get(l, s).wallMs - get(l, 'C').wallMs) / 1000),
    dl = rounds.map((l) => load(l, s).all - load(l, 'C').all)
  const m = (a) => a.reduce((x, y) => x + y, 0) / a.length,
    sg = (x, d) => (x >= 0 ? '+' : '') + x.toFixed(d)
  console.log(
    `| ${s}−C | ${dw.map((x) => sg(x, 2)).join(', ')} | ${sg(m(dw), 2)} | ${dl.map((x) => sg(x, 0)).join(', ')} | ${sg(m(dl), 0)} |`,
  )
}
const same = (s) =>
  new Set(
    runs
      .filter((r) => r.side === s)
      .map((r) => r.pkgs.map((p) => p.tests).join(';')),
  ).size === 1
console.log(
  `\nTest results identical across rounds: ${sides.map((x) => `${x} ${same(x)}`).join(', ')}`,
)
