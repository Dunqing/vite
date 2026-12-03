// Copy of bench-data/vitest-pretransform/scripts/phase.mjs plus a "fetches" count (from patch-vitest4-fetch-timing.mjs).
import fs from 'node:fs'
export default class P {
  onTestRunEnd(mods) {
    const files = []
    let t = {
      transform: 0,
      setup: 0,
      import: 0,
      tests: 0,
      env: 0,
      load: 0,
      fetches: 0,
    }
    for (const { task: f } of mods) {
      const sf = f.setupFetchDuration ?? 0,
        cf = f.collectFetchDuration ?? 0
      const r = {
        file: f.filepath ?? f.name,
        transform: sf + cf,
        setup: Math.max((f.setupDuration ?? 0) - sf, 0),
        import: Math.max((f.collectDuration ?? 0) - cf, 0),
        tests: f.result?.duration ?? 0,
        env: f.environmentLoad ?? 0,
        load: (f.setupDuration ?? 0) + (f.collectDuration ?? 0),
        fetches: (f.setupFetchCount ?? 0) + (f.collectFetchCount ?? 0),
      }
      for (const k in t) t[k] += r[k]
      files.push(r)
    }
    if (process.env.PHASE_OUT)
      fs.writeFileSync(
        process.env.PHASE_OUT,
        JSON.stringify({ total: t, files }),
      )
    process.stdout.write(`\n[phases] ${JSON.stringify(t)}\n`)
  }
}
