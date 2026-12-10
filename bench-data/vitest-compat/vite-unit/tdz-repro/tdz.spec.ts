import { expect, test } from 'vitest'
// test -> b -> a -> (b, cycle). ESM order: a evaluates first, reading bDefault before b ran.
// Here b reads aConst after a ran, so no TDZ for b. The case below is a -> b first:
import { aConst } from './a'
import { bSeen } from './b'
test('report', () => {
  console.log(
    'RESULT bSeen=' +
      JSON.stringify(bSeen) +
      ' aConst.b=' +
      JSON.stringify(aConst.b),
  )
  expect(1).toBe(1)
})
