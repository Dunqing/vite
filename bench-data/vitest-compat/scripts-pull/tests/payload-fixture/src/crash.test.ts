import { test } from 'vitest'
import { table } from './big'

test('the worker dies', () => {
  if (table.length) process.kill(process.pid, 'SIGKILL')
})
