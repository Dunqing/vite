// Real-code workload: every .ts file under a source dir is a "test file" entry. Each visit is a
// fresh client: registerClient + compileEntry + notifyPayloadDelivered. Optional concurrency.
// Usage: node real.mjs <rolldownPkgDir> <srcDir> [rounds=3] [concurrency=1] [limit=0]
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { pathToFileURL } from 'node:url'
const [pkg, src, ROUNDS = 3, CONC = 1, LIMIT = 0] = process.argv
  .slice(2)
  .map((x, i) => (i > 1 ? +x : x))
const { dev, transformSync } = await import(
  pathToFileURL(path.join(pkg, 'dist/experimental-index.mjs')).href
)
const files = fs
  .readdirSync(src, { recursive: true })
  .filter(
    (f) =>
      /\.ts$/.test(f) && !/\.d\.ts$|binding|__tests__|__tests_dts__/.test(f),
  )
  .sort()
  .slice(0, LIMIT || undefined)
  .map((f) => path.join(src, f))
const counts = {}
const DELAY = +(process.env.DELAY_MS ?? 0)
const hook = (n) =>
  function () {
    counts[n] = (counts[n] ?? 0) + 1
    if (n === 'transform' && DELAY) {
      const e = performance.now() + DELAY
      while (performance.now() < e);
    }
    return null
  }
// TRANSFORM=1: transform TS in a JS plugin that returns a source map, as Vite's pipeline does,
// so every module carries a sourcemap chain like on nuxt.
const tsPlugin = {
  name: 'ts',
  transform(code, id) {
    if (!process.env.TRANSFORM || !/\.ts$/.test(id)) return null
    const r = transformSync(id, code, { sourcemap: true })
    return { code: r.code, map: r.map }
  },
}
const counter = {
  name: 'counter',
  ...Object.fromEntries(
    [
      'buildStart',
      'resolveId',
      'load',
      'transform',
      'moduleParsed',
      'buildEnd',
      'resolveDynamicImport',
      'renderStart',
      'generateBundle',
      'renderChunk',
      'augmentChunkHash',
      'writeBundle',
      'closeBundle',
      'watchChange',
      'onLog',
      'outputOptions',
      'options',
    ].map((h) => [h, hook(h)]),
  ),
}
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'mrreal-'))
fs.writeFileSync(
  path.join(tmp, 'entry.js'),
  files.map((f) => `import(${JSON.stringify(f)});`).join('\n'),
)
const engine = await dev(
  {
    input: path.join(tmp, 'entry.js'),
    cwd: path.dirname(src),
    platform: 'node',
    plugins: [tsPlugin, counter],
    external: (id) =>
      (!id.startsWith('.') && !path.isAbsolute(id)) ||
      /binding|\.node$/.test(id),
    experimental: { devMode: { lazy: true, moduleRunner: true } },
  },
  { dir: path.join(tmp, 'dist'), sourcemap: !process.env.NOMAP },
  { watch: { skipWrite: true } },
)
await engine.run()
let cid = 0
async function visit(f) {
  const c = `c${cid++}`
  const t0 = performance.now()
  await engine.registerClient(c)
  const out = await engine.compileEntry(`${f}?rolldown-lazy=1`, c)
  // DUMP=<dir>: write each payload (code and map) for a byte comparison between builds.
  if (process.env.DUMP) {
    fs.mkdirSync(process.env.DUMP, { recursive: true })
    const n = `${String(cid).padStart(4, '0')}-${path.basename(f)}`
    fs.writeFileSync(path.join(process.env.DUMP, `${n}.js`), out.code)
    if (out.sourcemap)
      fs.writeFileSync(path.join(process.env.DUMP, `${n}.map`), out.sourcemap)
  }
  await engine.notifyPayloadDelivered(out.filename)
  const ms = performance.now() - t0
  await engine.removeClient(c)
  return {
    ms,
    bytes: out.code.length + (out.sourcemap?.length ?? 0),
    modules: (out.code.match(/\/\/#region /g) ?? []).length,
  }
}
const q = (a, p) => [...a].sort((x, y) => x - y)[Math.floor(p * (a.length - 1))]
for (let r = 0; r < ROUNDS; r++) {
  for (const k in counts) delete counts[k]
  const res = []
  const queue = [...files]
  const t0 = performance.now()
  await Promise.all(
    Array.from({ length: CONC }, async () => {
      while (queue.length) res.push(await visit(queue.shift()))
    }),
  )
  const wall = performance.now() - t0
  const ms = res.map((x) => x.ms)
  const small = res.filter((x) => x.modules < 20).map((x) => x.ms)
  console.log(
    JSON.stringify({
      round: r,
      files: res.length,
      wallMs: +wall.toFixed(0),
      mean: +(ms.reduce((a, b) => a + b, 0) / ms.length).toFixed(2),
      p50: +q(ms, 0.5).toFixed(2),
      p90: +q(ms, 0.9).toFixed(2),
      smallN: small.length,
      smallMean: small.length
        ? +(small.reduce((a, b) => a + b, 0) / small.length).toFixed(2)
        : 0,
      modulesMean: +(
        res.reduce((a, x) => a + x.modules, 0) / res.length
      ).toFixed(1),
      kbMean: +(
        res.reduce((a, x) => a + x.bytes, 0) /
        res.length /
        1000
      ).toFixed(0),
      hooks: { ...counts },
    }),
  )
}
await engine.close()
fs.rmSync(tmp, { recursive: true, force: true })
