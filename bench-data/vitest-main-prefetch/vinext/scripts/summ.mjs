// node summ.mjs <dir holding cold/ and warm/> : per state tables, paired per-round differences vs A, mode counts
import fs from 'node:fs'
const root = process.argv[2]
const mean = (a) => a.reduce((x, y) => x + y, 0) / a.length
const sg = (x, d = 2) => (x >= 0 ? '+' : '') + x.toFixed(d)
const SPLIT = 77 // s: main's fast mode is below this, its slow mode above 80
for (const state of ['cold', 'warm']) {
  const rows = fs
    .readFileSync(`${root}/${state}/results.jsonl`, 'utf8')
    .trim()
    .split('\n')
    .map(JSON.parse)
  const get = (r) => {
    const p = JSON.parse(
      fs.readFileSync(
        `${root}/${state}/${r.label}-${r.side}.phase.json`,
        'utf8',
      ),
    )
    const n = p.files.length
    return {
      wall: r.wallMs / 1000,
      load: p.total.load / n,
      imp: p.total.import / n,
      fetch: p.total.transform / n,
      tests: p.total.tests / n,
      rpc: r.counters.fetch,
      warm: r.counters.warmEntries,
      prewarm: r.counters.prewarm,
      exit: r.exit,
      result: `${r.files} / ${r.tests}`,
    }
  }
  const by = {}
  for (const r of rows) (by[r.side] ??= {})[r.label] = get(r)
  const all = [...new Set(rows.map((r) => r.label))]
    .filter((l) => l[0] === 'r')
    .sort((a, b) => a.slice(1) - b.slice(1))
  const sets = [
    ['r1–r5', all.slice(0, 5)],
    ...(all.length > 5 ? [[`r1–r${all.length}`, all]] : []),
  ]
  for (const [name, rounds] of sets) {
    console.log(`\n## ${state}, ${name}\n`)
    console.log(
      '| side | runs | wall s mean (median) | load ms/file | import ms/file | fetch wait ms/file | tests ms/file | rpc fetches | warm snapshot entries (57 calls) | prewarm calls | exit | results |',
    )
    console.log('|---|---|---|---|---|---|---|---|---|---|---|---|')
    for (const s of ['A', 'A2', 'B']) {
      const rs = rounds.map((l) => by[s][l])
      const m = (k, d = 0) => mean(rs.map((r) => r[k])).toFixed(d)
      const u = (k) => [...new Set(rs.map((r) => r[k]))].sort().join(', ')
      const w = rs.map((r) => r.wall).sort((a, b) => a - b)
      const med =
        (w[Math.floor((w.length - 1) / 2)] + w[Math.ceil((w.length - 1) / 2)]) /
        2
      console.log(
        `| ${s} | ${rs.length} | ${m('wall', 2)} (${med.toFixed(2)}) | ${m('load')} | ${m('imp')} | ${m('fetch')} | ${m('tests')} | ${u('rpc')} | ${u('warm')} | ${u('prewarm')} | ${u('exit')} | ${u('result')} |`,
      )
    }
    console.log(`\nPer round minus A (${rounds.join(', ')}):\n`)
    console.log('| pair | metric | per round | mean |')
    console.log('|---|---|---|---|')
    for (const s of ['A2', 'B'])
      for (const [k, label, d] of [
        ['wall', 'wall s', 2],
        ['load', 'load ms/file', 0],
        ['imp', 'import ms/file', 0],
        ['fetch', 'fetch wait ms/file', 0],
        ['tests', 'tests ms/file', 0],
      ]) {
        const ds = rounds.map((l) => by[s][l][k] - by.A[l][k])
        console.log(
          `| ${s}−A | ${label} | ${ds.map((x) => sg(x, d)).join(', ')} | ${sg(mean(ds), d)} |`,
        )
      }
    console.log(`\nWall modes (${name}), split at ${SPLIT} s:\n`)
    console.log('| side | fast runs (mean s) | slow runs (mean s) |')
    console.log('|---|---|---|')
    for (const [label, sides] of [
      ['A + A2', ['A', 'A2']],
      ['B', ['B']],
    ]) {
      const w = sides.flatMap((s) => rounds.map((l) => by[s][l].wall))
      const f = w.filter((x) => x < SPLIT),
        sl = w.filter((x) => x >= SPLIT)
      const c = (a) =>
        a.length
          ? `${a.length} (${mean(a).toFixed(1)}: ${Math.min(...a).toFixed(1)}–${Math.max(...a).toFixed(1)})`
          : '0'
      console.log(`| ${label} | ${c(f)} | ${c(sl)} |`)
    }
  }
}
