// V side: the project's own config with experimental.lazyImports on (no CLI mapping in #12149).
// Copied next to each project's vite config as vitest.lazy.config.mjs; BASE is replaced with its file name.
import base from './BASE'
const cfg =
  typeof base === 'function'
    ? await base({ command: 'serve', mode: 'test' })
    : base
export default {
  ...cfg,
  test: {
    ...cfg.test,
    experimental: { ...cfg.test?.experimental, lazyImports: true },
  },
}
