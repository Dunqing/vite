import { vi } from 'vitest'
// a relative path in a helper module, resolved from this file
export function mockGreet() {
  vi.doMock('../greet', () => ({ greet: () => 'helper-mocked' }))
}
