const fs = require('fs')
const [, , oldD, newD] = process.argv
const load = (f) => {
  const j = JSON.parse(fs.readFileSync(f)),
    m = new Map()
  for (const r of j.testResults) {
    m.set(r.name, r.status)
    for (const a of r.assertionResults)
      m.set(r.name + ' > ' + a.fullName, a.status)
  }
  return m
}
const bad = (m) =>
  new Set([...m].filter(([, s]) => s === 'failed').map(([k]) => k))
const isFile = (k) => !k.includes(' > ')
for (const s of ['vitest-unit', 'vite-unit', 'vue-core']) {
  const M = {}
  for (const [n, d] of [
    ['old', oldD],
    ['new', newD],
  ])
    for (const x of 'CN') M[n + x] = load(`${d}/${s}/${x}.json`)
  const only = (n) =>
    [...bad(M[n + 'N'])].filter((k) => isFile(k) && !bad(M[n + 'C']).has(k))
  console.log(
    s,
    Object.entries(M)
      .map(
        ([k, m]) =>
          `${k} files ${[...bad(m)].filter(isFile).length} tests ${[...bad(m)].filter((k) => !isFile(k)).length} of ${m.size}`,
      )
      .join(' | '),
    '| runner-only files old',
    only('old').length,
    'new',
    only('new').length,
  )
  for (const x of 'CN') {
    const o = bad(M['old' + x]),
      w = bad(M['new' + x])
    for (const k of w)
      if (!o.has(k))
        console.log('  NEW FAIL', x, k, '(was', M['old' + x].get(k) + ')')
    for (const k of o)
      if (!w.has(k)) console.log('  now ok', x, k, M['new' + x].get(k))
    for (const k of M['old' + x].keys())
      if (!M['new' + x].has(k)) console.log('  gone', x, k)
  }
}
