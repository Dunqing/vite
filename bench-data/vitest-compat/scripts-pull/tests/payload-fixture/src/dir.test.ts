import fs from 'node:fs'
import os from 'node:os'
import { expect, test } from 'vitest'
import { table } from './big'

test('no payload file is left once the worker has it', () => {
  expect(table.length).toBeGreaterThan(0)
  const names = fs
    .readdirSync(os.tmpdir())
    .filter((n) => n.startsWith('vitest-rolldown-payloads-'))
  if (process.env.EXPECT_DIR) expect(names).toHaveLength(1)
  else expect(names).toEqual([])
  for (const name of names)
    expect(fs.readdirSync(`${os.tmpdir()}/${name}`)).toEqual([])
})
