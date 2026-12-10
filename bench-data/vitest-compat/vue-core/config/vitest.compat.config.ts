// vitest-compat harness (bench-data/vitest-compat/vue-core): VITEST_ROLLDOWN_MODULE_RUNNER=1 adds the
// N side's Rolldown dev engine to the ssr environment (the projects extend the root config);
// otherwise this is the repository's config without its e2e projects.
import path from 'node:path'
// @ts-expect-error harness only
import { runner } from '/home/user/vite/bench-data/vitest-compat/scripts/runner-config.mjs'
import base from './vitest.config'

// Harness fix (both sides): the e2e and e2e-browser projects are dropped. e2e-browser's
// @vitest/browser-playwright 4.1.12 fails to start under the #12149 Vitest (5.2.0-beta.1), which blocks
// every project. Neither of them is run here.
;(base as any).test.projects = (base as any).test.projects.filter(
  (p: any) => !['e2e', 'e2e-browser'].includes(p.test?.name),
)
if (process.env.VITEST_ROLLDOWN_MODULE_RUNNER === '1')
  runner(
    base,
    import.meta.dirname,
    ['packages/**/__tests__/**/*.{test,spec}.[tj]s?(x)'],
    [path.resolve(import.meta.dirname, 'scripts/setup-vitest.ts')],
  )
export default base
