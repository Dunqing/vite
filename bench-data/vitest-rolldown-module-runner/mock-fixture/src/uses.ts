import { existsSync } from 'node:fs'
import { marked } from 'marked'
import { greet } from './greet'
import { which } from './redirected'
export const useAll = () => ({
  greeting: greet('m'),
  exists: existsSync('/'),
  md: marked.parse('# x'),
  which,
})
