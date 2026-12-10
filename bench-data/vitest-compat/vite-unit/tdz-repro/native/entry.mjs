import { aConst } from './a.mjs'
import { bSeen } from './b.mjs'
console.log(
  'RESULT bSeen=' +
    JSON.stringify(bSeen) +
    ' aConst.b=' +
    JSON.stringify(aConst.b),
)
