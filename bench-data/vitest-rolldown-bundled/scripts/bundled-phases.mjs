// Times a bundled `ssr` environment: initial Rolldown build, then fetchModule of each test entry and its chunks.
import { createServer } from 'vite'
const t0 = performance.now()
const server = await createServer({
  configFile: process.argv[2],
  server: { middlewareMode: true, ws: false },
  logLevel: 'warn',
})
const env = server.environments.ssr
const tCreate = performance.now()
await env.bundledDev._waitForInitialBuildSuccess()
const tBuild = performance.now()
let bytes = 0,
  n = 0
const mf = env.bundledDev.memoryFiles
const files = [...mf.files.keys()].map((k) => [k, mf.get(k)])
for (const [k, f] of files)
  if (k.endsWith('.js')) {
    bytes += f.source.length
    n++
  }
const big = files
  .filter(([k]) => k.endsWith('.js'))
  .map(([k, f]) => [k, f.source.length])
  .sort((a, b) => b[1] - a[1])
  .slice(0, 5)
const seen = new Set()
let fetches = 0
async function walk(url, importer) {
  const key = importer ? new URL(url, 'file:///' + importer).pathname : url
  if (seen.has(key)) return
  seen.add(key)
  const r = await env.fetchModule(url, importer)
  fetches++
  if (!('code' in r)) return
  const deps = [...r.code.matchAll(/__vite_ssr_import__\("(\.[^"]+)"/g)].map(
    (m) => m[1],
  )
  await Promise.all(deps.map((d) => walk(d, r.id)))
}
for (const e of env.config.build.rolldownOptions.input) await walk(e)
const tFetch = performance.now()
console.log(
  JSON.stringify(
    {
      createMs: Math.round(tCreate - t0),
      buildMs: Math.round(tBuild - tCreate),
      fetchAllMs: Math.round(tFetch - tBuild),
      jsChunks: n,
      jsMB: +(bytes / 1e6).toFixed(1),
      fetches,
      biggest: big.map(([k, s]) => `${k} ${(s / 1e6).toFixed(2)}MB`),
    },
    null,
    1,
  ),
)
await server.close()
