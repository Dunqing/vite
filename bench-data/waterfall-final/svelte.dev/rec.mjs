// node rec.mjs <side M|P> <page> <out.json>: fresh dev server (kept dep cache), cold request, dump trace.
import { spawn } from 'node:child_process'
import fs from 'node:fs'
const [side, page, out] = process.argv.slice(2)
const app = '/home/user/w/app/apps/svelte.dev'
fs.copyFileSync(
  new URL('./trace.config.ts', import.meta.url),
  app + '/trace.config.ts',
)
const port = 5198
const t0 = Date.now()
const child = spawn(
  process.execPath,
  [
    'node_modules/vite/bin/vite.js',
    'dev',
    '--config',
    'trace.config.ts',
    '--port',
    String(port),
    '--strictPort',
    '--bypass-lock',
  ],
  {
    cwd: app,
    stdio: ['ignore', 'pipe', 'pipe'],
    detached: true,
    env: {
      ...process.env,
      FORCE_COLOR: '0',
      BENCH_CACHEDIR: 'node_modules/.vite-' + side,
    },
  },
)
const kill = () => {
  try {
    process.kill(-child.pid, 'SIGKILL')
  } catch {}
}
process.on('exit', kill)
let log = ''
await new Promise((res, rej) => {
  child.stdout.on('data', (d) => {
    log += d
    if (/ready in/.test(log)) res()
  })
  child.stderr.on('data', (d) => (log += d))
  setTimeout(() => rej(new Error('timeout\n' + log)), 120000)
})
const ready = Date.now() - t0
const reqStart = Date.now()
const r = await fetch(`http://localhost:${port}${page}`)
const body = await r.text()
const reqEnd = Date.now()
const trace = await (await fetch(`http://localhost:${port}/__trace`)).json()
// align: trace times are ms since the vite process's timeOrigin; the request's are wall clock
fs.writeFileSync(
  out,
  JSON.stringify({
    side,
    page,
    ready,
    status: r.status,
    bytes: body.length,
    coldMs: reqEnd - reqStart,
    ...trace,
  }),
)
console.log(
  side,
  page,
  'pre',
  trace.pre,
  'status',
  r.status,
  'cold',
  reqEnd - reqStart,
  'ms; fetches',
  trace.fetches.length,
  'evals',
  trace.evals.length,
)
kill()
process.exit(0)
