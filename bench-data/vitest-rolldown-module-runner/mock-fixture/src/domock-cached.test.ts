import { expect, test, vi } from 'vitest'
// A module that first runs after `vi.doMock` gets the mock of a dependency that ran already, and
// after `vi.doUnmock` the dependency that ran (Vitest checks mocks on every request).
test('doMock and doUnmock reach a cached static import', async () => {
  const { greet: original } = await import('./greet')
  expect(original('x')).toBe('hello x')
  vi.doMock('./greet', () => ({ greet: () => 'do-mocked' }))
  expect((await import('./helpers/late-a')).greet('x')).toBe('do-mocked')
  vi.doUnmock('./greet')
  expect((await import('./helpers/late-b')).greet).toBe(original)
})
