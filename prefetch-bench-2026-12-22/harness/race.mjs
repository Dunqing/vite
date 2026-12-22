// race.mjs <side> <wide> : Vitest-like runner (mock and original share one module id) on a controlled transport.
// Sweeps the number of microtasks between the original's answer and a slot being freed.
const [side, wide] = [process.argv[2], +process.argv[3]]
const { ModuleRunner, EvaluatedModules } = await import(`/home/user/bench/vite-${side}/packages/vite/dist/node/module-runner.js`)
const tick = async (n) => { for (let i = 0; i < n; i++) await null }
const settle = () => new Promise((r) => setTimeout(r, 2))
async function once(gap, first) {
  const held = new Map()
  const S = Array.from({ length: wide }, (_, i) => `/s${i}`)
  const code = (l) => l.map((u) => `await __vite_ssr_import__(${JSON.stringify(u)});`).join('')
  const mods = { '/w': ['/y', ...S, '/x'], '/y': ['/x'], '/entry': ['/w'] }
  const ev = new EvaluatedModules()
  const fetchModule = async (url, importer, o) => {
    if (url === '/x') return { code: '', file: null, id: '/x', url: '/x', invalidate: false, mock: true }
    if (o?.cached) return { cache: true }
    if (url === '/x?orig' || S.includes(url)) await new Promise((r) => held.set(url, r))
    const deps = mods[url] ?? []
    return { code: url === '/x?orig' ? 'REAL' : code(deps), file: url, id: url === '/x?orig' ? '/x' : url, url: url === '/x?orig' ? '/x?orig' : url, invalidate: !o?.cached, staticImports: deps }
  }
  let seen
  class R extends ModuleRunner {
    async cachedRequest(url, mod, cs = [], md) {
      if (mod.meta?.mock) { // like VitestMocker: factory calls importOriginal
        if (mod.mocked) return mod.mocked
        return mod.mocked = (async () => { const n = await this.cachedModule('/x?orig', '/y'); return { ...(await super.cachedRequest('/x?orig', n, cs, undefined)) } })()
      }
      return super.cachedRequest(url, mod, cs, md)
    }
  }
  const r = new R({ evaluatedModules: ev, hmr: false, sourcemapInterceptor: false, transport: { async invoke(p) { const { name, data } = p.data; return { result: name === 'getBuiltins' ? [] : await fetchModule(...data) } } } }, {
    startOffset: 0,
    async runInlinedModule(ctx, c, m) {
      if (m.id === '/x') { seen = c; return }
      for (const d of mods[m.id] ?? []) await ctx.__vite_ssr_import__(d)
    },
    async runExternalModule() { return {} },
  })
  const p = r.import('/entry').catch((e) => { seen ??= 'ERR ' + e.message })
  await settle()
  if (!held.has('/x?orig')) return 'original not requested'
  const a = held.get('/x?orig'), b = held.get('/s0'); held.delete('/x?orig'); held.delete('/s0')
  if (first === 'orig') { a(); await tick(gap); b?.() } else { b?.(); await tick(gap); a() }
  for (let i = 0; i < 400 && seen === undefined; i++) await settle()
  const res = seen
  for (let i = 0; i < 6; i++) { for (const f of held.values()) f(); held.clear(); await settle() }
  await Promise.race([p, settle()])
  return res === 'REAL' ? 'ok' : res === '' ? 'ORIGINAL LOST' : String(res)
}
const c = {}
for (const f of ['orig', 'slot']) for (let g = 0; g < 40; g++) { const o = await once(g, f); (c[o] ??= []).push(f + g) }
console.log(side, 'wide', wide, Object.fromEntries(Object.entries(c).map(([k, v]) => [k, v.length + (k === 'ok' ? '' : ' ' + v.join(','))])))
process.exit(0)
