import { afterEach, expect, test, vi } from 'vitest'
import { mockGreet } from './helpers/mock-greet'
afterEach(() => {
  vi.doUnmock('./greet')
  vi.resetModules()
})
test('vi.doMock with a relative path in a helper module', async () => {
  mockGreet()
  const { greet } = await import('./greet')
  expect(greet('x')).toBe('helper-mocked')
})
