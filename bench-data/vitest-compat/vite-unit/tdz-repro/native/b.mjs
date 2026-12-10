import { aConst } from './a.mjs'
let seen
try {
  seen = aConst
} catch (e) {
  seen = `throws: ${e.name}`
}
export const bSeen = seen
export const bDefault = 'b'
