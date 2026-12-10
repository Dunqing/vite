// Investigation only: per-file means of the RMR_PROFILE records (rolldownProfiled in vitest-rolldown-runner.js).
//   node prof-summ.mjs <profile dir> [<phase.json>]
// Counters are cumulative per runner (one runner per test file); the last record of a test file holds its totals.
// importMs is summed over the file's imports (setup files and the test file).
import fs from 'node:fs'
const [dir, phase] = process.argv.slice(2)
const per = new Map()
for (const f of fs.readdirSync(dir).filter((f) => f.endsWith('.jsonl')))
  for (const line of fs
    .readFileSync(`${dir}/${f}`, 'utf8')
    .trim()
    .split('\n')) {
    const r = JSON.parse(line)
    const e = per.get(r.testFile) ?? { importMs: 0, imports: 0 }
    per.set(r.testFile, {
      ...r,
      importMs: e.importMs + r.importMs,
      imports: e.imports + 1,
    })
  }
const rows = [...per.values()]
const keys = [
  'importMs',
  'fetchMs',
  'serverMs',
  'payloadMs',
  'externalMs',
  'beforeRunMs',
  'bytes',
  'payloads',
  'externalLoads',
  'beforeRuns',
  'bundled',
  'externals',
  'imports',
]
const mean = (k) => rows.reduce((s, r) => s + (r[k] ?? 0), 0) / rows.length
const m = Object.fromEntries(keys.map((k) => [k, mean(k)]))
// payloadMs (evaluatePayload) holds the externals its `loadExternal` lines load; externals loaded later
// (`import()` of an external) fall outside it, so the split below is approximate
m.payloadScriptMs = Math.max(m.payloadMs - m.externalMs, 0)
m.evalRestMs = m.importMs - m.fetchMs - m.payloadMs - m.beforeRunMs
m.rpcOverheadMs = m.fetchMs - m.serverMs
const median = (k) => {
  const a = rows.map((r) => r[k] ?? 0).sort((x, y) => x - y)
  return a[a.length >> 1]
}
m.medianBundled = median('bundled')
m.medianExternals = median('externals')
m.medianBytes = median('bytes')
if (phase) {
  const j = JSON.parse(fs.readFileSync(phase, 'utf8'))
  m.vitestLoadMs = j.total.load / j.files.length
  m.vitestFetchMs = j.total.transform / j.files.length
}
m.files = rows.length
for (const [k, v] of Object.entries(m))
  console.log(
    k.padEnd(16),
    typeof v === 'number' ? (v > 1000 ? Math.round(v) : v.toFixed(1)) : v,
  )
