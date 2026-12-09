import { expect, test, vi } from 'vitest'
// @ts-expect-error a module that does not exist, like an app's virtual module
import { value } from '#virtual/does-not-exist'
vi.mock('#virtual/does-not-exist', () => ({ value: 42 }))
test('a mock of a module that does not resolve', () => {
  expect(value).toBe(42)
})
test('an unmocked import that does not resolve still fails', async () => {
  await expect(import('./helpers/imports-missing')).rejects.toThrow(
    /zz-not-installed/,
  )
})
