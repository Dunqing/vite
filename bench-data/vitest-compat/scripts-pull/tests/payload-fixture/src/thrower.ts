import { table } from './big'

interface Options {
  message: string
}

export function thrower({ message }: Options): never {
  table.length
  throw /*THROW*/ new Error(message)
}
