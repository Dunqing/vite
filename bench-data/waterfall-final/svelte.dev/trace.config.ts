import type { Plugin } from 'vite'
// Wraps svelte.dev's vite.config.ts and records, for the SSR environment:
// - every fetchModule call: url, start, end, full (code) or cache/externalized;
// - every module evaluation by the runner: id, start, end (end includes awaiting its imports);
// GET /__trace returns the events and resets nothing.
import config from './vite.config.ts'

const t0 = performance.timeOrigin
const now = () => performance.timeOrigin + performance.now() - t0
const fetches: any[] = []
const evals: any[] = []
const reqs: any[] = []
let patched = false

const tracer: Plugin = {
  name: 'bench-tracer',
  configureServer(server) {
    const env = server.environments.ssr as any
    const orig = env.fetchModule.bind(env)
    env.fetchModule = async (url: string, importer?: string, options?: any) => {
      const s = now()
      try {
        const r = await orig(url, importer, options)
        fetches.push({
          url,
          s,
          e: now(),
          kind: 'code' in r ? 'full' : 'cache' in r ? 'cache' : 'ext',
        })
        return r
      } catch (err) {
        fetches.push({ url, s, e: now(), kind: 'error' })
        throw err
      }
    }
    const proto = Object.getPrototypeOf(env)
    const desc =
      Object.getOwnPropertyDescriptor(proto, 'runner') ??
      Object.getOwnPropertyDescriptor(Object.getPrototypeOf(proto), 'runner')
    Object.defineProperty(env, 'runner', {
      configurable: true,
      get() {
        const r = desc!.get!.call(env)
        patchRunner(r)
        return r
      },
    })
    const patchRunner = (runner: any) => {
      if (patched || !runner) return
      patched = true
      const ev = runner.evaluator
      const run = ev.runInlinedModule.bind(ev)
      ev.runInlinedModule = async (context: any, code: string, mod: any) => {
        const s = now()
        try {
          return await run(context, code, mod)
        } finally {
          evals.push({ id: mod.url ?? mod.id, s, e: now() })
        }
      }
    }
    server.middlewares.use((req, res, next) => {
      if (req.url !== '/__trace') {
        if (
          !req.url?.startsWith('/@') &&
          !req.url?.startsWith('/node_modules')
        ) {
          const r = { url: req.url, s: now(), e: 0 }
          reqs.push(r)
          res.on('finish', () => {
            r.e = now()
          })
        }
        return next()
      }
      res.setHeader('content-type', 'application/json')
      res.end(
        JSON.stringify({
          fetches,
          evals,
          reqs,
          pre: env.config.dev.preTransformRequests,
        }),
      )
    })
  },
}

const pt = process.env.BENCH_PT === '1'
export default {
  ...config,
  ...(pt && {
    environments: {
      ...config.environments,
      ssr: {
        ...config.environments?.ssr,
        dev: { ...config.environments?.ssr?.dev, preTransformRequests: true },
      },
    },
  }),
  ...(process.env.BENCH_CACHEDIR && { cacheDir: process.env.BENCH_CACHEDIR }),
  plugins: [tracer, ...(config.plugins ?? [])],
}
