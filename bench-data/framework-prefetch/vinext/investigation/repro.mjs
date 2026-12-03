// node repro.mjs <n> <delayMs> [do]: a worker sends n concurrent fetches through a service binding
// to a Node handler that answers after delayMs with a ~4 KB JSON body (like a fetchModule result).
// "do" runs them from a Durable Object, as @cloudflare/vite-plugin's runner does.
import { createRequire } from 'node:module'
const require = createRequire(
  '/home/user/bench/app/node_modules/.pnpm/miniflare@5.20261117.0-beta_@types+node@25.9.9/node_modules/miniflare/package.json',
)
const {
  Miniflare,
  convertV4MiniflareOptions,
} = require('/home/user/bench/app/node_modules/.pnpm/miniflare@5.20261117.0-beta_@types+node@25.9.9/node_modules/miniflare')
const [n = 3500, delay = 0, mode = 'worker'] = process.argv.slice(2)
let reached = 0
const script = `
async function run(env, n) {
  const t0 = Date.now(); let errors = 0, retried = 0; const lat = []
  await Promise.all(Array.from({ length: n }, async (_, i) => {
    const s = Date.now()
    for (let a = 0; a < 3; a++) try {
      const r = await env.NODE.fetch(new Request('http://x/', { method: 'POST', body: JSON.stringify({ i, pad: 'x'.repeat(200) }) }))
      await r.json(); lat.push(Date.now() - s); return
    } catch (e) { errors++; if (a === 0) retried++; globalThis.lastErr = String(e) }
  }))
  lat.sort((a, b) => a - b)
  return { n, ms: Date.now() - t0, errors, retried, p50: lat[lat.length >> 1], max: lat.at(-1), lastErr: globalThis.lastErr }
}
export class Runner { constructor(s, env) { this.env = env } async fetch(req) { return Response.json(await run(this.env, +new URL(req.url).searchParams.get('n'))) } }
export default { async fetch(req, env) {
  if (${JSON.stringify(mode)} === 'do') return env.RUNNER.get(env.RUNNER.idFromName('x')).fetch(req)
  return Response.json(await run(env, +new URL(req.url).searchParams.get('n')))
} }`
const mf = new Miniflare(
  convertV4MiniflareOptions({
    workers: [
      {
        name: 'repro',
        compatibilityDate: '2026-01-01',
        modulesRoot: '/',
        modules: [
          { type: 'ESModule', path: '/repro-worker.mjs', contents: script },
        ],
        durableObjects: { RUNNER: 'Runner' },
        serviceBindings: {
          NODE: async (req) => {
            await req.json()
            reached++
            if (+delay) await new Promise((r) => setTimeout(r, +delay))
            return Response.json({
              code: 'y'.repeat(+(process.env.REPRO_BYTES ?? 4000)),
            })
          },
        },
      },
    ],
  }),
)
const t = Date.now()
const res = await (
  await mf.dispatchFetch(`http://localhost/?n=${n}`, {
    signal: AbortSignal.timeout(600000),
  })
).json()
console.log(
  JSON.stringify({
    mode,
    delay: +delay,
    reached,
    wall: Date.now() - t,
    ...res,
  }),
)
await mf.dispose()
