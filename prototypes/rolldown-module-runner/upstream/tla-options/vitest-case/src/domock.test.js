import { expect, test } from 'vitest'
import { mockDep } from './helper.js'
mockDep()
test('a helper that calls vi.doMock and imports something else', async () => {
  expect((await import('./dep.js')).value).toBe('mock 2')
})
