// V side for nuxt: nuxt's config (with the bench plugin) and experimental.lazyImports on, at the root and in
// the `unit` project (no CLI mapping in #12149). Copied to the nuxt checkout's root.
import base from './vitest.config'
const lazy = (t: any) => ({
  ...t,
  experimental: { ...t?.experimental, lazyImports: true },
})
base.test = lazy(base.test)
const unit = (base.test!.projects as any[]).find(
  (p) => p?.test?.name === 'unit',
)
unit.test = lazy(unit.test)
export default base
