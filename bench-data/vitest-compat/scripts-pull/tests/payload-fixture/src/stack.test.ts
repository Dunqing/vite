import fs from 'node:fs'
import path from 'node:path'
import { expect, test, vi } from 'vitest'
import { thrower } from './thrower'
import { where } from './where'

const file = (name: string) => path.join(import.meta.dirname, name)
const caught = (fn: () => unknown): Error => {
  try {
    fn()
  } catch (error) {
    return error as Error
  }
  throw new Error('no error')
}

test('the first stack, with `node:fs` replaced by the test', () => {
  const spies = (['openSync', 'readSync', 'readFileSync'] as const).map(
    (name) =>
      vi.spyOn(fs, name).mockImplementation(() => {
        throw new Error('mocked')
      }),
  )
  const stack = caught(() => thrower({ message: 'x' })).stack!
  for (const spy of spies) spy.mockRestore()
  expect(stack.split('\n')[1]).toContain(
    `thrower (${where(file('thrower.ts'), 'THROW')})`,
  )
  expect(stack).toContain(`${file('stack.test.ts')}:`)
  expect(stack).not.toContain('__rolldown_hmr_patch')
})

test('a stack while `process` is replaced', () => {
  vi.stubGlobal('process', { mock: true })
  const { stack } = caught(() => thrower({ message: 'x' }))
  vi.unstubAllGlobals()
  expect(stack).toContain(where(file('thrower.ts'), 'THROW'))
})

test('a payload that an `import()` brings later', async () => {
  const { lateError } = await import('./late')
  expect(lateError().stack).toContain(where(file('late.ts'), 'LATE'))
})

test('after `vi.resetModules`', async () => {
  vi.resetModules()
  const again = await import('./thrower')
  expect(again.thrower).not.toBe(thrower)
  const stack = caught(() => again.thrower({ message: 'x' })).stack!
  expect(stack).toContain(where(file('thrower.ts'), 'THROW'))
})
