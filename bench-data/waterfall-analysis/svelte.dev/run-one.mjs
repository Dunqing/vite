// One measurement: fresh `vite dev` process, first SSR request (cold), then the
// same request twice more (warm). Prints one JSON line.
// usage: node run-one.mjs <side> <page> <cache: fresh|kept> <outdir> <round>
// MP and BP run with BENCH_SSR_PRETRANSFORM=1 (see bench.config.ts).
// Peak RSS is the Vite process's VmHWM from /proc, read after the warm requests
// and just before SIGTERM (Linux).
import { spawn } from 'node:child_process'
import fs from 'node:fs'
import path from 'node:path'

const [side, page, cache, outdir, round] = process.argv.slice(2)
const app = fs.realpathSync(process.env.BENCH_APP)
const port = 5199
const pretransform = side.endsWith('P') && side !== 'P'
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
    'bench.config.ts',
    '--port',
    String(port),
    '--strictPort',
  ],
  {
    cwd: app,
    stdio: ['ignore', 'pipe', 'pipe'],
    env: {
      ...process.env,
      FORCE_COLOR: '0',
      LC_ALL: 'C',
      BENCH_SSR_PRETRANSFORM: pretransform ? '1' : '0',
    },
    detached: true,
  },
)
const closed = new Promise((resolve) =>
  child.once('close', () => resolve('closed')),
)
const terminate = (signal, pid = -child.pid) => {
  if (!child.pid || child.exitCode !== null || child.signalCode !== null) return
  try {
    process.kill(pid, signal)
  } catch (err) {
    if (err.code !== 'ESRCH') throw err
  }
}
for (const signal of ['SIGINT', 'SIGTERM']) {
  process.once(signal, () => {
    terminate('SIGKILL')
    process.exit(signal === 'SIGINT' ? 130 : 143)
  })
}
const request = (p, opts) =>
  fetch(`http://localhost:${port}${p}`, {
    signal: AbortSignal.timeout(180_000),
    ...opts,
  })
let out = ''
let deadline
try {
  await new Promise((res, rej) => {
    deadline = setTimeout(() => rej(new Error('vite ready timeout')), 90_000)
    child.stdout.on('data', (d) => {
      out += d
      fs.writeSync(log, d)
      if (/ready in/.test(out)) res()
    })
    child.stderr.on('data', (d) => fs.writeSync(log, d))
    child.once('error', rej)
    child.once('exit', (c, signal) => rej(new Error(`exited ${c ?? signal}`)))
  })
  const tReady = performance.now() - t0
  clearTimeout(deadline)
  const get = async (p) => {
    const s = performance.now()
    const r = await request(p, { redirect: 'manual' })
    const body = await r.text()
    return { ms: performance.now() - s, status: r.status, body }
  }
  const cold = await get(page)
  const count1 = await (await request('/__bench')).json()
  const warm1 = await get(page)
  const warm2 = await get(page)
  const count2 = await (await request('/__bench')).json()
  fs.writeFileSync(path.join(outdir, 'html', `${tag}.html`), cold.body)
  const status = fs.readFileSync(`/proc/${child.pid}/status`, 'utf8')
  // a fresh evaluation with the server's transforms cached
  await (await request('/__bench/reset')).json()
  const rerun = await get(page)
  const count3 = await (await request('/__bench')).json()
  const hwm = /^VmHWM:\s+(\d+) kB$/m.exec(status)
  if (!hwm || +hwm[1] === 0) throw new Error('missing VmHWM')
  fs.writeFileSync(path.join(outdir, 'rss', `${tag}.txt`), status)
  if (count1.ssrPreTransform !== pretransform)
    throw new Error(`ssr preTransformRequests=${count1.ssrPreTransform}`)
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
      rerun_ms: +rerun.ms.toFixed(1),
      rerun_status: rerun.status,
      fetch_after_rerun: count3,
      peak_rss_bytes: +hwm[1] * 1024,
    }),
  )
  const cooldown = new Promise((resolve) =>
    setTimeout(resolve, 3000, 'timeout'),
  )
  terminate('SIGTERM')
  if ((await Promise.race([closed, cooldown])) === 'timeout') {
    throw new Error('Vite process did not exit in 3 seconds')
  }
  await cooldown
} finally {
  clearTimeout(deadline)
  terminate('SIGKILL')
}
