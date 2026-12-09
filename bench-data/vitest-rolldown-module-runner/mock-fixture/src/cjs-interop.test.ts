import { expect, test } from 'vitest'

test('import() of a CommonJS external unwraps __esModule + default', async () => {
  const name = 'cjs-interop'
  const mod = await import(`./fixtures/node_modules/${name}/index.cjs`)
  expect(mod.default()).toBe('cjs default')
  expect(mod.named).toBe('named')
})
