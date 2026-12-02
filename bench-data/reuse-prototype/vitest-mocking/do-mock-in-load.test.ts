import { expect, test, vi } from 'vitest'
import { value as before } from './target'

// during the test file's load: mock a module it already imported, then
// import it again dynamically
vi.doMock('./target', () => ({ value: 'mocked' }))
const { value: after } = await import('./target')

test('doMock then dynamic import in the same load', () => {
  expect(before).toBe('original')
  expect(after).toBe('mocked')
})
