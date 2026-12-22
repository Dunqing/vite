import { expect, test, vi } from 'vitest'
import { table } from './big'
import { value } from './dep'
import { mockNested } from './nested/helper'

vi.mock('./dep', () => ({ value: 'mock' }))

test('the importer of a hoisted mock', () => {
  expect(table.length).toBeGreaterThan(0)
  expect(value).toBe('mock')
})

test('the importer of a mock in a helper', async () => {
  mockNested()
  expect((await import('./nested/dep')).value).toBe('nested mock')
})
