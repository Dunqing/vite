// diag.mjs <on|off>: count prefetches / fetches / warm-module use (not part of the measured runs).
// Edits the installed Vitest dist files and vite-B's module-runner.js, keeping .diag-orig copies.
import fs from 'node:fs'
import path from 'node:path'
const W = '/home/user/w'
const mode = process.argv[2]
const hook = (k) =>
  `(process.env.PF_DIAG_OUT && process.getBuiltinModule("fs").appendFileSync(process.env.PF_DIAG_OUT, process.pid + " " + ${k} + "\\n"))`
const pnpm = `${W}/app/node_modules/.pnpm`
const chunks = fs
  .readdirSync(pnpm)
  .filter((d) => d.startsWith('vitest@'))
  .map((d) => `${pnpm}/${d}/node_modules/vitest/dist/chunks`)
const vitestEdits = [
  // worker: every call into Vitest's transport, RPC fetches, warm snapshot use
  ['const vitest = getCachedVitestImport(id, state().config.root);', (m) => `${hook('"transport"')}; ${m}`],
  ['const result = await trackFetchTime(rpc().fetch(id, importer, environment(), options, otelCarrier));', (m) => `${hook('"rpcFetch"')}; ${m}`],
  ['warmModules ??= rpc().fetchWarmModules(', (m) => `if (!warmModules) ${hook('"warmCall"')}; ${m}`],
  ['if (warmResult) {', (m) => `${m} ${hook('"warmHit" + (warmResult.staticImports ? "SI" : "")')};`],
  // server: snapshot size, prewarm
  ['return warm;\n', (m) => `${hook('"snapshot " + Object.keys(warm).length + " " + Object.values(warm).filter((v) => v.staticImports).length')}; ${m}`],
  ['this._prewarming = prewarmModuleGraph(this.project, environment, files, (url, importer) => fetchModule(url, importer, environment))', (m) => `${hook('"prewarm"')}; ${m.replace('=> fetchModule(', `=> (${hook('"prewarmFetch"')}, fetchModule)(`)}`],
]
const files = []
for (const dir of chunks)
  for (const f of fs.readdirSync(dir)) if (f.endsWith('.js')) files.push(path.join(dir, f))
files.push(`${W}/vite-B/packages/vite/dist/node/module-runner.js`)
if (mode === 'off') {
  for (const f of files)
    if (fs.existsSync(f + '.diag-orig')) {
      fs.rmSync(f)
      fs.renameSync(f + '.diag-orig', f)
    }
  console.log('restored')
  process.exit()
}
const seen = new Map()
for (const f of files) {
  let s = fs.readFileSync(f, 'utf8')
  const edits = f.endsWith('module-runner.js')
    ? [['(this.debug?.("[module runner] prefetching", url),', (m) => `(${hook('"pf"')}, ${m.slice(1)}`]]
    : vitestEdits
  let n = 0
  for (const [anchor, rep] of edits)
    if (s.includes(anchor)) {
      s = s.replace(anchor, rep)
      seen.set(anchor, (seen.get(anchor) ?? 0) + 1)
      n++
    }
  if (n) {
    fs.copyFileSync(f, f + '.diag-orig')
    fs.rmSync(f) // new inode, pnpm may hardlink
    fs.writeFileSync(f, s)
  }
}
for (const [a] of vitestEdits)
  if (seen.get(a) !== chunks.length) throw new Error('anchor ' + a + ' ' + seen.get(a))
if (seen.size !== vitestEdits.length + 1) throw new Error('vite anchor missing')
console.log('instrumented')
