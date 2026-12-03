const path = require('path')
const { pathToFileURL } = require('url')
const { chromium } = require('playwright')
;(async () => {
  const [viteDir, pre] = process.argv.slice(2)
  const vite = await import(
    pathToFileURL(path.join(viteDir, 'dist/node/index.js')).href
  )
  const server = await vite.createServer({
    root: path.resolve('graph'),
    configFile: false,
    logLevel: 'silent',
    server: {
      port: 5199,
      strictPort: true,
      hmr: false,
      preTransformRequests: pre === 'on',
    },
    environments: { client: { dev: { preTransformRequests: pre === 'on' } } },
    optimizeDeps: { noDiscovery: true, include: [] },
  })
  await server.listen()
  const b = await chromium.launch()
  const p = await b.newPage()
  const t0 = Date.now()
  const reqs = {}
  p.on('request', (r) => {
    const u = new URL(r.url()).pathname
    if (u.startsWith('/src/')) reqs[u] = { s: Date.now() - t0 }
  })
  p.on('requestfinished', (r) => {
    const u = new URL(r.url()).pathname
    if (reqs[u]) reqs[u].e = Date.now() - t0
  })
  await p.goto('http://localhost:5199/', { waitUntil: 'networkidle' })
  const rows = Object.entries(reqs).sort((a, b) => a[1].s - b[1].s)
  console.log(
    `preTransformRequests=${pre}, all module responses done at ${Math.max(...rows.map(([, v]) => v.e))} ms`,
  )
  for (const [u, v] of rows)
    console.log(
      '  ' + u.replace('/src/', '').padEnd(8),
      String(v.s).padStart(4),
      '→',
      String(v.e).padStart(4),
    )
  await b.close()
  await server.close()
})()
