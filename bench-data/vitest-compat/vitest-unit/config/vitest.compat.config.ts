// @ts-expect-error harness only
import { runner } from '/home/user/vite/bench-data/vitest-compat/scripts/runner-config.mjs'
// vitest-compat harness (bench-data/vitest-compat/vitest-unit): one project (threads) instead of
// threads/forks/vmThreads, typecheck off. VITEST_ROLLDOWN_MODULE_RUNNER=1 adds the N side's Rolldown
// dev engine to the ssr environment; otherwise the config is the classic one.
import { resolve } from 'pathe'
import base from './vite.config'

const config: any = base
delete config.test.projects
config.test.pool = process.env.COMPAT_POOL || 'threads'
config.test.typecheck = { enabled: false }
if (process.env.VITEST_ROLLDOWN_MODULE_RUNNER === '1') {
  runner(
    config,
    import.meta.dirname,
    ['test/**/*.{test,spec}.?(c|m)[jt]s?(x)', ...config.test.includeSource],
    [config.test.setupFiles]
      .flat()
      .map((f: string) => resolve(import.meta.dirname, f)),
  )
}
export default config
