// Bench-only Vite plugin added to the suite's root config on every side.
// - BENCH_PT=1: sets server.preTransformRequests and environments.<env>.dev.preTransformRequests = true
//   for the runner envs listed in BENCH_PT_ENVS (default "client,ssr").
// - Counts transform hook calls per environment (all calls and distinct ids) and records the resolved
//   preTransformRequests of every environment of every server; writes JSON to BENCH_STATS on exit.
import fs from 'node:fs'
const g = (globalThis.__benchStats ??= { servers: [], transforms: {}, ids: {} })
if (!globalThis.__benchExitHook && process.env.BENCH_STATS) {
  globalThis.__benchExitHook = true
  process.on('exit', () => {
    const out = {
      servers: g.servers,
      transforms: g.transforms,
      distinctIds: Object.fromEntries(
        Object.entries(g.ids).map(([k, v]) => [k, v.size]),
      ),
    }
    fs.writeFileSync(process.env.BENCH_STATS, JSON.stringify(out))
  })
}
export default function benchPlugin() {
  return {
    name: 'bench:stats',
    config() {
      if (process.env.BENCH_PT !== '1') return
      const envs = (process.env.BENCH_PT_ENVS || 'client,ssr').split(',')
      return {
        server: { preTransformRequests: true },
        environments: Object.fromEntries(
          envs.map((e) => [e, { dev: { preTransformRequests: true } }]),
        ),
      }
    },
    configureServer(server) {
      g.servers.push({
        root: server.config.root,
        server: server.config.server.preTransformRequests,
        envs: Object.fromEntries(
          Object.entries(server.environments).map(([n, e]) => [
            n,
            e.config.dev.preTransformRequests,
          ]),
        ),
      })
    },
    transform(code, id) {
      const n = this.environment?.name ?? '?'
      g.transforms[n] = (g.transforms[n] ?? 0) + 1
      ;(g.ids[n] ??= new Set()).add(id)
    },
  }
}
