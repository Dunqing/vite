import { afterEach, expect, test, vi } from 'vitest'
afterEach(() => {
  vi.unstubAllEnvs()
  vi.resetModules()
  vi.doUnmock('./greet')
})
test('vi.doMock then import', async () => {
  vi.doMock('./greet', () => ({ greet: () => 'do-mocked' }))
  const { greet } = await import('./greet')
  expect(greet('d')).toBe('do-mocked')
})
test('resetModules re-runs a module', async () => {
  vi.stubEnv('ZZ_MODE', 'one')
  expect((await import('./env')).mode).toBe('one')
  vi.resetModules()
  vi.stubEnv('ZZ_MODE', 'two')
  expect((await import('./env')).mode).toBe('two')
})
test('importActual and importMock', async () => {
  const actual = await vi.importActual<typeof import('./greet')>('./greet')
  expect(actual.greet('x')).toBe('hello x')
  const mocked = await vi.importMock<typeof import('./greet')>('./greet')
  expect(vi.isMockFunction(mocked.greet)).toBe(true)
})
