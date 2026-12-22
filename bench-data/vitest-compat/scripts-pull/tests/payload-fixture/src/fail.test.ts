import { expect, test } from 'vitest'
import { thrower } from './thrower'

interface Shape {
  a: number
}

test('an assertion', () => {
  const shape: Shape = { a: 1 }
  expect(shape).toEqual({ a: 2 })
})

test('an error in a module', () => {
  thrower({ message: 'from the module' })
})
