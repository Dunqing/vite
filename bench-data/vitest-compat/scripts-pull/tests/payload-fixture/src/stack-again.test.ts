import path from 'node:path'
import { expect, test } from 'vitest'
import { lateError } from './late'
import { where } from './where'

test('another graph under the same payload name', () => {
  expect(lateError().stack).toContain(
    where(path.join(import.meta.dirname, 'late.ts'), 'LATE'),
  )
})
