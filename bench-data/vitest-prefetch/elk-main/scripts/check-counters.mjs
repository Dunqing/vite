// Temporary counters for the check runs only (never active in measured rounds).
//   node check-counters.mjs <vitest dir> <vite-b dir> [--revert]
// Each event is a line appended to $CHECK_LOG: prefetch, snapshot <size>, warmhit <url>, rpc <url>, prewarm <n>.
import fs from 'node:fs'
import path from 'node:path'
const [vt, vb, flag] = process.argv.slice(2)
const chunks = path.join(vt, 'dist/chunks')
const log = (s) =>
  `process.env.CHECK_LOG&&process.getBuiltinModule("fs").appendFileSync(process.env.CHECK_LOG,${s}+"\\n")`
const edits = [
  [
    '(this.debug?.("[module runner] prefetching", url), ',
    `(${log('"prefetch "+url')}, this.debug?.("[module runner] prefetching", url), `,
  ],
  [
    'warmModules ??= rpc().fetchWarmModules(environment(), state().ctx.files.map((file) => file.filepath)).catch(() => null);',
    `warmModules ??= rpc().fetchWarmModules(environment(), state().ctx.files.map((file) => file.filepath)).then((w) => (${log('"snapshot "+Object.keys(w).length')}, w)).catch(() => null);`,
  ],
  [
    'if (warmResult) {',
    `if (warmResult) {\n\t\t\t\t\t\t\t${log('"warmhit "+id')};`,
  ],
  [
    'const result = await trackFetchTime(',
    `${log('"rpc "+id')};\n\t\t\t\t\tconst result = await trackFetchTime(`,
  ],
  [
    'async function prewarmModuleGraph(project, environment, files, fetchModule) {',
    `async function prewarmModuleGraph(project, environment, files, fetchModule) {\n\t${log('"prewarm "+files.length')};`,
  ],
]
const targets = [
  ...fs
    .readdirSync(chunks)
    .filter((f) => f.endsWith('.js'))
    .map((f) => path.join(chunks, f)),
  path.join(vb, 'dist/node/module-runner.js'),
]
if (flag === '--revert') {
  for (const f of targets)
    if (fs.existsSync(`${f}.ck-orig`)) fs.renameSync(`${f}.ck-orig`, f)
  console.log('reverted')
  process.exit(0)
}
for (const [a, b] of edits) {
  const hits = targets.filter((f) => fs.readFileSync(f, 'utf8').includes(a))
  if (
    hits.length !== 1 ||
    fs.readFileSync(hits[0], 'utf8').split(a).length !== 2
  )
    throw new Error(`anchor not unique: ${a} ${hits}`)
  const f = hits[0]
  if (!fs.existsSync(`${f}.ck-orig`)) fs.copyFileSync(f, `${f}.ck-orig`)
  fs.writeFileSync(
    f,
    fs.readFileSync(f, 'utf8').replace(a, () => b),
  )
  console.log('patched', path.basename(f), a.slice(0, 40))
}
