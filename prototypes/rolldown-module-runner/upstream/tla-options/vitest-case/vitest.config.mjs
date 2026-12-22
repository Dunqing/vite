import { runner } from '/home/user/vite/bench-data/vitest-compat/scripts-pull/runner-config.mjs'
const config = {
  test: {
    maxWorkers: 1,
    include: ['src/*.test.js'],
    experimental: { lazyImports: process.env.LAZY === '1' },
  },
}
export default process.env.VITEST_ROLLDOWN_MODULE_RUNNER === '1'
  ? runner(config, import.meta.dirname, config.test.include)
  : config
