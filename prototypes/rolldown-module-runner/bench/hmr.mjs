// HMR patch output and latency for an edit sequence. One client holds the payloads of the first
// `hold` entries under <srcDir> (copied to a temp dir); then `edits` files get an appended export,
// one at a time, and each HMR update is recorded.
// Usage: node hmr.mjs <rolldownPkg> <srcDir> [hold=40] [edits=30] ; DUMP=<dir> writes each patch.
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { pathToFileURL } from 'node:url'
const [pkg, srcArg, HOLD = 40, EDITS = 30] = process.argv
  .slice(2)
  .map((x, i) => (i > 1 ? +x : x))
const { dev, transformSync } = await import(
  pathToFileURL(path.join(pkg, 'dist/experimental-index.mjs')).href
)
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'mrhmr-'))
// Keep the tree's tsconfig chain: <tmp>/pkg/src/node with <tmp>/pkg/tsconfig.base.json next to it.
// The whole parent dir (sibling imports such as ../shared) is copied; entries come from <srcDir>.
const src = path.join(tmp, 'pkg/src', path.basename(srcArg))
fs.cpSync(path.dirname(srcArg), path.dirname(src), { recursive: true })
for (const f of ['package.json'])
  if (fs.existsSync(path.join(srcArg, '../..', f)))
    fs.copyFileSync(path.join(srcArg, '../..', f), path.join(tmp, 'pkg', f))
if (fs.existsSync(path.join(srcArg, '../../tsconfig.base.json')))
  fs.copyFileSync(
    path.join(srcArg, '../../tsconfig.base.json'),
    path.join(tmp, 'pkg/tsconfig.base.json'),
  )
const files = fs
  .readdirSync(src, { recursive: true })
  .filter((f) => /\.ts$/.test(f) && !/\.d\.ts$|__tests__|__tests_dts__/.test(f))
  .sort()
  .map((f) => path.join(src, f))
// Plain dev mode: the entry imports the first `hold` files statically, so the client holds them
// from the entry chunk.
fs.writeFileSync(
  path.join(tmp, 'entry.js'),
  files
    .slice(0, HOLD)
    .map(
      (f, i) =>
        `import * as m${i} from ${JSON.stringify(f)}; globalThis.__m${i} = m${i};`,
    )
    .join('\n'),
)
const tsPlugin = {
  name: 'ts',
  transform(code, id) {
    if (!/\.ts$/.test(id)) return null
    const r = transformSync(id, code, { sourcemap: true })
    return { code: r.code, map: r.map }
  },
}
let waiter = null
const engine = await dev(
  {
    input: path.join(tmp, 'entry.js'),
    cwd: tmp,
    platform: 'node',
    plugins: [tsPlugin],
    external: (id) =>
      /^(node:|[a-z@])/i.test(id) && !id.startsWith('rolldown:'),
    experimental: { devMode: true },
  },
  { dir: path.join(tmp, 'dist'), sourcemap: true },
  {
    onHmrUpdates: (r) => waiter?.(r),
    onOutput: (r) => {
      if (process.env.DEBUG && r instanceof Error)
        console.error('BUILD', r.message.slice(0, 600))
    },
  },
)
await engine.run()
await engine.ensureLatestBuildOutput()
if (process.env.DEBUG)
  console.error('state', JSON.stringify(await engine.getBundleState()))
await engine.registerClient('c1')
const held = new Set(files.slice(0, HOLD))
// Edit the entries the client holds.
const BATCH = +(process.env.BATCH ?? 1) // files edited together, landing in one update
const targets = files.slice(0, Math.min(HOLD, EDITS))
const res = []
for (let i = 0; i * BATCH < targets.length; i++) {
  const batch = targets.slice(i * BATCH, (i + 1) * BATCH)
  const f = batch[0]
  const got = new Promise((r) => {
    waiter = r
  })
  const t0 = performance.now()
  for (const g of batch)
    fs.appendFileSync(
      g,
      `\nexport const __hmr_edit_${i} = ${i};\nimport.meta.hot?.accept();\n`,
    )
  const r = await Promise.race([
    got,
    new Promise((r) => setTimeout(() => r('timeout'), 15000)),
  ])
  const ms = performance.now() - t0
  if (process.env.DEBUG)
    console.error(
      f,
      engine.moduleGraph?.getModuleIds?.().includes(f),
      r === 'timeout' ? r : r.changedFiles,
    )
  if (r === 'timeout' || r instanceof Error) {
    res.push({ f, ms, kind: String(r) })
    continue
  }
  for (const u of r.updates) {
    const up = u.update
    res.push({
      f: path.basename(f),
      ms,
      kind: up.type,
      bytes: up.code?.length ?? 0,
      map: up.sourcemap?.length ?? 0,
      regions: (up.code?.match(/\/\/#region /g) ?? []).length,
    })
    if (process.env.DUMP && up.type === 'Patch') {
      fs.mkdirSync(process.env.DUMP, { recursive: true })
      const n = `${String(i).padStart(3, '0')}-${path.basename(f)}`
      fs.writeFileSync(path.join(process.env.DUMP, `${n}.js`), up.code)
      if (up.sourcemap)
        fs.writeFileSync(path.join(process.env.DUMP, `${n}.map`), up.sourcemap)
    }
  }
  if (r.updates.length && r.updates[0].update.type === 'Patch') {
    /* client ran it */ await engine.notifyPayloadDelivered(
      r.updates[0].update.filename,
    )
  }
  await new Promise((r) => setTimeout(r, 50))
}
const patches = res.filter((x) => x.kind === 'Patch')
const mean = (a) => a.reduce((s, x) => s + x, 0) / (a.length || 1)
console.log(
  JSON.stringify({
    held: held.size,
    edits: targets.length,
    kinds: res.reduce((a, x) => ((a[x.kind] = (a[x.kind] ?? 0) + 1), a), {}),
    patchMs: +mean(patches.map((x) => x.ms)).toFixed(2),
    regions: +mean(patches.map((x) => x.regions)).toFixed(1),
    kb: +(mean(patches.map((x) => x.bytes + x.map)) / 1e3).toFixed(0),
  }),
)
await engine.close()
fs.rmSync(tmp, { recursive: true, force: true })
