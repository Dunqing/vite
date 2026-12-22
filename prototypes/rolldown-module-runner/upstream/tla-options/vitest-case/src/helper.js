import { vi } from 'vitest'
import { table } from './table.js'
// Vitest turns the import of `./table.js` into a top-level `await import()`, because this module calls `vi.doMock`.
export function mockDep() {
  const value = 'mock ' + table.length
  vi.doMock('./dep.js', () => ({ value }))
}
