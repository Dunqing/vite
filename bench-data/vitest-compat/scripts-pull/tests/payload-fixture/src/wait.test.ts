import fs from 'node:fs'
import { test } from 'vitest'
import { table } from './big'

test('waits to be killed', async () => {
  fs.writeFileSync(process.env.READY!, String(table.length))
  await new Promise((resolve) => setTimeout(resolve, 15000))
})
