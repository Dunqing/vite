import { late } from './late-big'

export type Unused = { a: 1 }

export function lateError(): Error {
  late.length
  return /*LATE*/ new Error('late')
}
