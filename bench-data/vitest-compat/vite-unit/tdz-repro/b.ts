import { aConst } from './a'
let seen: unknown
try {
  seen = aConst
} catch (e) {
  seen = `throws: ${(e as Error).name}`
}
export const bSeen = seen
export const bDefault = 'b'
