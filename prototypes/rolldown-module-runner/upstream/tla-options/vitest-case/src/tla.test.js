import { expect, test } from 'vitest'
import { ready } from './tla.js'
const now = (() => {
  try {
    return ready
  } catch (e) {
    return e.message
  }
})()
test('a top-level await in a dependency', () => expect(now).toBe('yes'))
