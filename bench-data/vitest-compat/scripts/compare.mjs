// compare.mjs <dir>: per-file status from C.json and N.json (Vitest json reporter), written to
// <dir>/compare.md: counts, and the files that fail on one side only with N's first error.
import fs from 'node:fs'
import path from 'node:path'
const dir = process.argv[2]
const load = (side) => {
  const f = path.join(dir, `${side}.json`)
  if (!fs.existsSync(f)) return null
  const j = JSON.parse(fs.readFileSync(f, 'utf8'))
  const files = new Map()
  for (const r of j.testResults) {
    const rel = path.relative(process.env.COMPAT_ROOT ?? '/', r.name)
    const failed = r.assertionResults.filter((a) => a.status === 'failed')
    const msg = (r.message || failed[0]?.failureMessages?.[0] || '')
      .split('\n')
      .slice(0, 3)
      .join(' ⏎ ')
      .slice(0, 300)
    files.set(rel, {
      status: r.status,
      tests: r.assertionResults.length,
      failed: failed.length,
      failedNames: failed.map((a) => a.fullName),
      msg,
    })
  }
  return { j, files }
}
const C = load('C'),
  N = load('N')
const sum = (s) =>
  s &&
  `files ${[...s.files.values()].filter((f) => f.status === 'passed').length} passed / ${[...s.files.values()].filter((f) => f.status === 'failed').length} failed / ${[...s.files.values()].filter((f) => f.status !== 'passed' && f.status !== 'failed').length} other; tests ${s.j.numPassedTests} passed / ${s.j.numFailedTests} failed / ${s.j.numPendingTests + s.j.numTodoTests} skipped+todo`
let md = `| side | result |\n| --- | --- |\n| C | ${sum(C)} |\n| N | ${sum(N)} |\n\n`
const names = new Set([...(C?.files.keys() ?? []), ...(N?.files.keys() ?? [])])
const rows = []
for (const n of [...names].sort()) {
  const c = C?.files.get(n),
    x = N?.files.get(n)
  const cf = !c || c.status === 'failed',
    nf = !x || x.status === 'failed'
  if (cf === nf && (!cf || c?.failed === x?.failed)) continue
  rows.push(
    `| ${n} | ${c ? `${c.status} ${c.failed}/${c.tests}` : 'missing'} | ${x ? `${x.status} ${x.failed}/${x.tests}` : 'missing'} | ${(nf ? x?.msg : c?.msg)?.replaceAll('|', '\\|') ?? ''} |`,
  )
}
md += `Files whose result differs (${rows.length}):\n\n| file | C (failed/tests) | N (failed/tests) | first error (failing side) |\n| --- | --- | --- | --- |\n${rows.join('\n')}\n`
fs.writeFileSync(path.join(dir, 'compare.md'), md)
console.log(md.slice(0, 4000))
