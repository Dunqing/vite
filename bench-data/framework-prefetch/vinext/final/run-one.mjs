// node run-one.mjs <appDir> <userConfigFile> <side: off|off2|on> <page> <outdir> <round> [port]
// Fresh `vite dev` per sample. Cold = first request; then 2 warm requests. Peak RSS: VmHWM summed
// over the process tree (vite + workerd etc.) just before stop.
import { spawn, execSync } from 'node:child_process'
import fs from 'node:fs'
import path from 'node:path'
const [appDir, userCfg, side, page, outdir, round, port = '5199'] =
  process.argv.slice(2)
const app = fs.realpathSync(appDir)
const tmpl = fs.readFileSync(
  new URL('./bench.vite.config.ts.tmpl', import.meta.url),
  'utf8',
)
const astro = process.env.BENCH_KIND === 'astro'
const nuxt = process.env.BENCH_KIND === 'nuxt'
let benchCfg = 'bench.vite.config.ts'
if (nuxt) {
  const plugin = tmpl
    .replace(/import userConfig[^\n]*\n/, '')
    .replace(/const cfg: any = userConfig[\s\S]*$/, 'export { bench }\n')
  fs.mkdirSync(path.join(app, 'bench-layer'), { recursive: true })
  fs.writeFileSync(path.join(app, 'bench-layer/bench.plugin.ts'), plugin)
  fs.writeFileSync(
    path.join(app, 'bench-layer/nuxt.config.ts'),
    `import { bench } from './bench.plugin'\nexport default defineNuxtConfig({ vite: { plugins: [bench] } })\n`,
  )
} else if (astro) {
  // the same plugin, injected through the Astro config's `vite.plugins`
  const plugin = tmpl
    .replace(/import userConfig[^\n]*\n/, '')
    .replace(/const cfg: any = userConfig[\s\S]*$/, 'export { bench }\n')
  fs.writeFileSync(path.join(app, 'bench.plugin.ts'), plugin)
  fs.writeFileSync(
    path.join(app, 'bench.astro.config.ts'),
    `import cfg from './${userCfg}'\nimport { bench } from './bench.plugin.ts'\nconst c: any = cfg\nexport default { ...c, vite: { ...c.vite, plugins: [...(c.vite?.plugins ?? []), bench] } }\n`,
  )
  benchCfg = 'bench.astro.config.ts'
} else
  fs.writeFileSync(
    path.join(app, benchCfg),
    tmpl.replace('__USER_CONFIG__', './' + userCfg),
  )
fs.mkdirSync(path.join(outdir, 'logs'), { recursive: true })
const tag = `${round}-${side}-${page.replace(/\W+/g, '_')}`
const log = fs.openSync(path.join(outdir, 'logs', `${tag}.log`), 'w')
const t0 = performance.now()
const bin = nuxt
  ? 'node_modules/nuxt/bin/nuxt.mjs'
  : astro
    ? 'node_modules/astro/bin/astro.mjs'
    : 'node_modules/vite/bin/vite.js'
const args = nuxt
  ? ['dev', '--no-tui', '--extends', './bench-layer', '--port', port]
  : [
      'dev',
      '--config',
      benchCfg,
      '--port',
      port,
      ...(astro ? ['--ignore-lock'] : ['--strictPort']),
    ]
const child = spawn(process.execPath, [bin, ...args], {
  cwd: app,
  stdio: ['ignore', 'pipe', 'pipe'],
  detached: true,
  env: {
    ...process.env,
    FORCE_COLOR: '0',
    BENCH_CACHE_DIR:
      process.env.BENCH_CACHE_PER_SIDE === '1'
        ? `node_modules/.vite-bench-${side}`
        : undefined,
    BENCH_PT: '0',
    BENCH_ENV_PT: side === 'NE' ? '1' : '0',
  },
})
const tree = (pid) => {
  let out = [pid]
  try {
    for (const c of execSync(`pgrep -P ${pid}`)
      .toString()
      .trim()
      .split('\n')
      .filter(Boolean))
      out = out.concat(tree(+c))
  } catch {}
  return out
}
const kill = (sig) => {
  for (const p of tree(child.pid).reverse()) {
    try {
      process.kill(p, sig)
    } catch {}
  }
  try {
    process.kill(-child.pid, sig)
  } catch {}
}
process.on('exit', () => kill('SIGKILL'))
const hwm = () =>
  tree(child.pid).reduce((s, p) => {
    try {
      return (
        s +
        +(
          /^VmHWM:\s+(\d+)/m.exec(
            fs.readFileSync(`/proc/${p}/status`, 'utf8'),
          )?.[1] ?? 0
        )
      )
    } catch {
      return s
    }
  }, 0)
// peak RSS (MiB) per process name, summed over the tree
const hwmBy = () => {
  const by = {}
  for (const p of tree(child.pid)) {
    try {
      const st = fs.readFileSync(`/proc/${p}/status`, 'utf8')
      const name = /^Name:\s+(\S+)/m.exec(st)?.[1] ?? '?'
      by[name] =
        (by[name] ?? 0) +
        Math.round(+(/^VmHWM:\s+(\d+)/m.exec(st)?.[1] ?? 0) / 1024)
    } catch {}
  }
  return by
}
let out = ''
const ready = new Promise((res, rej) => {
  const to = setTimeout(() => rej(new Error('ready timeout')), 180000)
  const on = (d) => {
    out += d
    fs.writeSync(log, d)
    if ((nuxt ? /Ready in/ : /ready in/).test(out)) {
      clearTimeout(to)
      res()
    }
  }
  child.stdout.on('data', on)
  child.stderr.on('data', (d) => fs.writeSync(log, d))
  child.once('exit', (c) => rej(new Error('exited ' + c)))
})
const host = process.env.BENCH_HOST ?? 'localhost'
const get = async (p) => {
  const s = performance.now()
  const r = await fetch(`http://${host}:${port}${p}`, {
    redirect: 'manual',
    signal: AbortSignal.timeout(300000),
  })
  const b = await r.text()
  return {
    ms: performance.now() - s,
    status: r.status,
    bytes: b.length,
    body: b,
  }
}
// Nitro (SolidStart 2) loads the SSR entry eagerly after "ready" and a request waits only ~3.1s
// for it, then fails with 'Vite environment "ssr" is unavailable'. With BENCH_RETRY_UNAVAILABLE=1
// cold is the time until the first non-"unavailable" response, retries counted.
const getCold = async (p) => {
  const s = performance.now()
  let r,
    retries = 0
  for (;;) {
    r = await get(p)
    if (
      !(
        process.env.BENCH_RETRY_UNAVAILABLE === '1' &&
        r.status >= 500 &&
        /is unavailable/.test(r.body) &&
        retries < 20
      )
    )
      break
    retries++
  }
  return { ...r, ms: performance.now() - s, retries }
}
try {
  await ready
  const readyMs = performance.now() - t0
  // BENCH_DELAY_MS: idle time between "ready" and the first request (default 0)
  const delay = +(process.env.BENCH_DELAY_MS ?? 0)
  if (delay) await new Promise((r) => setTimeout(r, delay))
  const cold = await getCold(page)
  let stats = {}
  for (const p of ['/__bench', '/_nuxt/__bench']) {
    try {
      stats = await (await fetch(`http://${host}:${port}${p}`)).json()
      break
    } catch {}
  }
  const warm = await get(page)
  const warm2 = await get(page)
  console.log(
    JSON.stringify({
      round: +round,
      side,
      page,
      ready_ms: Math.round(readyMs),
      cold_ms: Math.round(cold.ms),
      warm_ms: Math.round(warm.ms),
      warm2_ms: Math.round(warm2.ms),
      status: [cold.status, warm.status, warm2.status],
      bytes: cold.bytes,
      cold_retries: cold.retries,
      ...(delay ? { delay_ms: delay } : {}),
      ...stats,
      peak_rss_mib: Math.round(hwm() / 1024),
      peak_rss_by_proc: hwmBy(),
      ...(() => {
        const text = fs.readFileSync(
          path.join(outdir, 'logs', `${tag}.log`),
          'utf8',
        )
        return {
          invoke_errors: (text.match(/\[bench-invoke\] error/g) ?? []).length,
          invoke_slow: (text.match(/\[bench-invoke\] slow/g) ?? []).length,
          connection_lost: (text.match(/Network connection lost/g) ?? [])
            .length,
        }
      })(),
      ...(process.env.BENCH_VERIFY
        ? { verify: JSON.parse(process.env.BENCH_VERIFY) }
        : {}),
    }),
  )
} finally {
  kill('SIGTERM')
  await new Promise((r) => setTimeout(r, 2500))
  kill('SIGKILL')
}
