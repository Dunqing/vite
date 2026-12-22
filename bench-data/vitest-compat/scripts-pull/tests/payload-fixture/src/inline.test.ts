import { expect, test } from 'vitest'
import { table } from './big'

interface Shape {
  length: number
}

test('a new inline snapshot', () => {
  const shape: Shape = { length: table.length }
  expect(shape).toMatchInlineSnapshot()
})
