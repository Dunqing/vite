// vitest-compat harness (bench-data/vitest-compat/vite-unit): VITEST_ROLLDOWN_MODULE_RUNNER=1 adds the
// N side's Rolldown dev engine to the ssr environment; otherwise this is the repository's config.
import path from 'node:path'
// @ts-expect-error harness only
import { runner } from '/home/user/vite/bench-data/vitest-compat/scripts/runner-config.mjs'
import base from './vitest.config'

if (process.env.VITEST_ROLLDOWN_MODULE_RUNNER === '1')
  runner(
    base,
    import.meta.dirname,
    ['packages/**/__tests__/**/*.spec.[tj]s'],
    [],
  )
export default base
