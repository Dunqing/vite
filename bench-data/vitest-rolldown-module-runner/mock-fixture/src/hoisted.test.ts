import { expect, test, vi } from 'vitest'
import { greet } from './greet'
const { spy } = vi.hoisted(() => ({ spy: vi.fn((n: string) => `spy ${n}`) }))
vi.mock('./greet', () => ({ greet: spy }))
test('vi.hoisted', () => {
  expect(greet('h')).toBe('spy h')
  expect(spy).toHaveBeenCalledWith('h')
})
