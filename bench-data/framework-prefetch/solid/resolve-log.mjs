import fs from 'node:fs'
// Preloaded with NODE_OPTIONS=--import (main thread and Nitro's dev worker thread). Appends the
// real path of every resolved `vite` / `vite/module-runner` import to $BENCH_RESOLVE_LOG.
import { registerHooks } from 'node:module'
import { fileURLToPath } from 'node:url'
import { isMainThread } from 'node:worker_threads'
const log = process.env.BENCH_RESOLVE_LOG
const seen = new Set()
if (log)
  registerHooks({
    resolve(specifier, context, next) {
      const r = next(specifier, context)
      if (
        /^vite(\/module-runner)?$/.test(specifier) &&
        r.url.startsWith('file:')
      ) {
        const p = fs.realpathSync(fileURLToPath(r.url))
        const key = `${isMainThread ? 'main' : 'worker'} ${specifier} ${p}`
        if (!seen.has(key)) {
          seen.add(key)
          fs.appendFileSync(log, key + '\n')
        }
      }
      return r
    },
  })
