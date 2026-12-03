// node rec.cjs <vite package dir> <graph> <on|off>: cold page load of the graph in Chromium.
// Prints JSON: time to window load (all modules evaluated), last module response, transforms, waves.
const path = require('path')
const { pathToFileURL } = require('url')
const { chromium } = require('playwright')
;(async () => {
  const [viteDir, root, pre] = process.argv.slice(2)
  const vite = await import(
    pathToFileURL(path.join(viteDir, 'dist/node/index.js')).href
  )
  const server = await vite.createServer({
    root,
    configFile: false,
    logLevel: 'silent',
    server: {
      port: 5199,
      strictPort: true,
      hmr: false,
      preTransformRequests: pre === 'on',
      watch: null,
    },
    environments: { client: { dev: { preTransformRequests: pre === 'on' } } },
    optimizeDeps: { noDiscovery: true, include: [] },
  })
  await server.listen()
  const b = await chromium.launch()
  const p = await b.newPage()
  let last = 0,
    n = 0
  const t0 = Date.now()
  p.on('requestfinished', (r) => {
    if (new URL(r.url()).pathname.startsWith('/src/')) {
      n++
      last = Date.now() - t0
    }
  })
  await p.goto('http://localhost:5199/', { waitUntil: 'load' })
  const loadMs = Date.now() - t0
  const check = await p.evaluate(() =>
    import('/src/entry.ts').then((m) => m.e0),
  )
  console.log(
    JSON.stringify({ pre, loadMs, lastResponseMs: last, requests: n, check }),
  )
  await b.close()
  await server.close()
})()
