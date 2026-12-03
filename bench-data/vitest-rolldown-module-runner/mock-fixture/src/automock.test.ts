import { expect, test, vi } from 'vitest'
import { greet } from './greet'
vi.mock('./greet')
test('automock', () => {
  expect(vi.isMockFunction(greet)).toBe(true)
  expect(greet('a')).toBeUndefined()
})
