import { runner } from '../../bench-data/vitest-compat/scripts-pull/runner-config.mjs'
const config = {
  test: {
    pool: process.env.FIXTURE_POOL || 'forks',
    isolate: process.env.FIXTURE_ISOLATE !== '0',
    maxWorkers: 1,
    include: ['src/**/*.test.ts'],
    testTimeout: 20000,
  },
}
export default process.env.VITEST_ROLLDOWN_MODULE_RUNNER === '1'
  ? runner(config, import.meta.dirname, config.test.include)
  : config
