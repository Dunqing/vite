// N side: the nuxt config with the `unit` project's ssr environment turned into a Rolldown dev engine
// in module runner mode. Every other project is unchanged.
// @ts-expect-error bench-only
import { runner } from '/home/user/w/scripts/runner-config.mjs'
import base from './vitest.config'
const unit = (base.test!.projects as any[]).find(
  (p) => p?.test?.name === 'unit',
)
runner(unit, import.meta.dirname, unit.test.include)
export default base
