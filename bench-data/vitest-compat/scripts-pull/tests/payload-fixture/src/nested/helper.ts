import { vi } from 'vitest'
// `./dep` is relative to this file, which the mocker reads from the stack. No other import here: Vitest
// turns the imports of a module with `vi.doMock` into top-level `await`s, which a static importer does
// not wait for in Rolldown's runner (internal-docs/module-runner/design.md)
export function mockNested(): void {
  vi.doMock('./dep', () => ({ value: 'nested mock' }))
}
