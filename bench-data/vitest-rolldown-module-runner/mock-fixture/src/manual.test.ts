import { expect, test, vi } from 'vitest'
import { useAll } from './uses'
vi.mock('./greet', () => ({ greet: (n: string) => `mocked ${n}` }))
vi.mock('node:fs', () => ({ existsSync: () => 'fake-fs' }))
vi.mock('marked', () => ({ marked: { parse: () => 'fake-md' } }))
vi.mock('./redirected')
test('manual, builtin, package and __mocks__ mocks', () => {
  expect(useAll()).toEqual({
    greeting: 'mocked m',
    exists: 'fake-fs',
    md: 'fake-md',
    which: 'from __mocks__',
  })
})
