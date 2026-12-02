// One measurement: fresh `vite dev` process, first SSR request (cold), then the
// same request twice more (warm). Prints one JSON line.
// usage: node run-one.mjs <side> <page> <cache: fresh|kept> <outdir> <round>
import { spawn } from 'node:child_process'
import fs from 'node:fs'
import path from 'node:path'

const [side, page, cache, outdir, round] = process.argv.slice(2)
const app = '/home/user/apps/svelte.dev/apps/svelte.dev'
const port = 5199
if (cache === 'fresh')
  fs.rmSync(path.join(app, 'node_modules/.vite'), {
    recursive: true,
    force: true,
  })

const tag = `${round}-${side}-${page.replace(/\W+/g, '_')}-${cache}`
const log = fs.openSync(path.join(outdir, 'logs', `${tag}.log`), 'w')
const t0 = performance.now()
const child = spawn(
  process.execPath,
  [
    'node_modules/vite/bin/vite.js',
    'dev',
    '--config',
    'bench-diag.config.ts',
    '--port',
    String(port),
    '--strictPort',
  ],
  {
    cwd: app,
    stdio: ['ignore', 'pipe', 'pipe'],
    env: { ...process.env, FORCE_COLOR: '0' },
    detached: true,
  },
)
let out = ''
const ready = new Promise((res, rej) => {
  child.stdout.on('data', (d) => {
    out += d
    fs.writeSync(log, d)
    if (/ready in/.test(out)) res()
  })
  child.stderr.on('data', (d) => fs.writeSync(log, d))
  child.on('exit', (c) => rej(new Error('exited ' + c)))
})
await ready
const tReady = performance.now() - t0
const get = async (p) => {
  const s = performance.now()
  const r = await fetch(`http://localhost:${port}${p}`, { redirect: 'manual' })
  const body = await r.text()
  return { ms: performance.now() - s, status: r.status, body }
}
const cold = await get(page)
const count1 = await (await fetch(`http://localhost:${port}/__bench`)).json()
const warm1 = await get(page)
const warm2 = await get(page)
const count2 = await (await fetch(`http://localhost:${port}/__bench`)).json()
fs.writeFileSync(path.join(outdir, 'html', `${tag}.html`), cold.body)
process.kill(-child.pid, 'SIGTERM')
await new Promise((r) => {
  child.on('exit', r)
  setTimeout(r, 3000)
})
console.log(
  JSON.stringify({
    round: +round,
    side,
    page,
    cache,
    ready_ms: +tReady.toFixed(1),
    cold_ms: +cold.ms.toFixed(1),
    warm_ms: +warm1.ms.toFixed(1),
    warm2_ms: +warm2.ms.toFixed(1),
    status: [cold.status, warm1.status, warm2.status],
    bytes: cold.body.length,
    fetch_cold: count1,
    fetch_after_warm: count2,
  }),
)
