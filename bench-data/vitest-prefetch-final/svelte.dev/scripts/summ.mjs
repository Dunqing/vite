// summ.mjs <out dir> <state>...: markdown summary of the measured rounds (w0 excluded)
import fs from 'node:fs'
const [dir, ...states] = process.argv.slice(2)
const f1 = (x) => x.toFixed(1),
  f2 = (x) => x.toFixed(2),
  sg = (x, f) => (x >= 0 ? '+' : '') + f(x)
const mean = (a) => a.reduce((s, x) => s + x, 0) / a.length
let md = ''
for (const state of states) {
  const runs = fs
    .readFileSync(`${dir}/${state}/results.jsonl`, 'utf8')
    .trim()
    .split('\n')
    .map(JSON.parse)
    .filter((r) => r.label !== 'w0')
  const rounds = [...new Set(runs.map((r) => r.label))]
  const m = {}
  for (const r of runs) {
    const t = { load: 0, import: 0, transform: 0, env: 0, tests: 0 }
    let n = 0
    for (const p of r.pkgs) {
      const j = JSON.parse(
        fs.readFileSync(
          `${dir}/${state}/${r.label}-${r.side}-${p.pkg}.phase.json`,
          'utf8',
        ),
      )
      n += j.files.length
      for (const k in t) t[k] += j.total[k]
    }
    for (const k in t) t[k] /= n
    m[`${r.label}/${r.side}`] = {
      wall: r.wallMs / 1000,
      files: n,
      ...t,
      results: r.pkgs.map((p) => `${p.pkg}: ${p.tests}`).join('; '),
      exits: r.pkgs.map((p) => p.exit).join('/'),
    }
  }
  const sides = ['A', 'A2', 'B']
  md += `## ${state}\n\nrounds: ${rounds.join(' ')}; ${m[`${rounds[0]}/A`].files} test files per run\n\n`
  md +=
    '| side | runs | wall s mean (min-max) | load ms/file | import ms/file | fetch wait ms/file | env ms/file | tests ms/file | results (per project) |\n|---|---|---|---|---|---|---|---|---|\n'
  for (const s of sides) {
    const xs = rounds.map((r) => m[`${r}/${s}`])
    const w = xs.map((x) => x.wall)
    md += `| ${s} | ${xs.length} | ${f2(mean(w))} (${f2(Math.min(...w))}-${f2(Math.max(...w))}) | ${f1(mean(xs.map((x) => x.load)))} | ${f1(mean(xs.map((x) => x.import)))} | ${f1(mean(xs.map((x) => x.transform)))} | ${f1(mean(xs.map((x) => x.env)))} | ${f1(mean(xs.map((x) => x.tests)))} | ${[...new Set(xs.map((x) => x.results))].join(' ‖ ')} |\n`
  }
  md += `\nPaired per-round differences vs A (${rounds.join(', ')}):\n\n| pair | wall s per round | mean | load ms/file per round | mean | import ms/file per round | mean | fetch wait ms/file per round | mean |\n|---|---|---|---|---|---|---|---|---|\n`
  for (const s of ['A2', 'B']) {
    const row = [`${s}-A`]
    for (const [k, f] of [
      ['wall', f2],
      ['load', f1],
      ['import', f1],
      ['transform', f1],
    ]) {
      const d = rounds.map((r) => m[`${r}/${s}`][k] - m[`${r}/A`][k])
      row.push(d.map((x) => sg(x, f)).join(', '), sg(mean(d), f))
    }
    md += `| ${row.join(' | ')} |\n`
  }
  // per project load
  md += `\nLoad ms/file by project (mean over rounds):\n\n| side | ${runs[0].pkgs.map((p) => p.pkg).join(' | ')} |\n|---|${runs[0].pkgs.map(() => '---').join('|')}|\n`
  for (const s of sides) {
    md += `| ${s} | ${runs[0].pkgs
      .map((p) =>
        f1(
          mean(
            rounds.map((r) => {
              const j = JSON.parse(
                fs.readFileSync(
                  `${dir}/${state}/${r}-${s}-${p.pkg}.phase.json`,
                  'utf8',
                ),
              )
              return j.total.load / j.files.length
            }),
          ),
        ),
      )
      .join(' | ')} |\n`
  }
  const allRes = new Set(runs.map((r) => m[`${r.label}/${r.side}`].results))
  md += `\nTest results identical across all ${runs.length} measured runs: ${allRes.size === 1 ? 'yes' : 'NO'}\n\n`
}
process.stdout.write(md)
