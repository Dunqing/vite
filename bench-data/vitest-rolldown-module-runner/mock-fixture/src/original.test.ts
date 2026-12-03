import { expect, test, vi } from 'vitest'
import { greet, LOUD } from './greet'
vi.mock('./greet', async (importOriginal) => {
  const actual = await importOriginal<typeof import('./greet')>()
  return { ...actual, LOUD: true }
})
test('importOriginal keeps the actual exports', () => {
  expect(greet('o')).toBe('hello o')
  expect(LOUD).toBe(true)
})
