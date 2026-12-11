import fs from 'node:fs'
const src = fs.readFileSync(process.argv[2], 'utf8').split('\n')
// member start = its leading /** line (or the member line)
const starts = []
let doc = 0
src.forEach((t, i) => {
  const n = i + 1
  if (/^  \/\*\*/.test(t)) doc = doc || n
  else if (/^  [#a-zA-Z_]/.test(t)) {
    starts.push([doc || n, t.trim().slice(0, 40)])
    doc = 0
  } else if (!/^  ( |\*)/.test(t) && !/^  \*\//.test(t)) {
  }
})
const cat = (name) => {
  const m = (re) => re.test(name)
  if (
    m(
      /^(transport|#entryFiles|#entryPulls|constructor|async import\(|#pullEntry|encodeHave|patchUrl|async importPatch|async dynamicImport)/,
    )
  )
    return 'H'
  if (
    m(
      /^(uninitializedExports|async #evaluated|#lazyPulls|async requestLazy|loadDynamic|async #waitFor|modulesToRun|beforeRun|reset\(|__exportAll|__reExport|moduleErrors|#bodyErrors|removeModuleCache|evaluating|initModule)/,
    )
  )
    return 'A'
  if (m(/^(globalThisAsTopLevelThis|#lazyNamespaces|lazyExports)/)) return 'P'
  return 'N'
}
const blocks = [[1, 'F', 'header']]
for (const [s, n] of starts) blocks.push([s, cat(n), n])
blocks.push([src.length, 'F', 'end'])
const override = {}
const set = (a, b, c) => {
  for (let i = a; i <= b; i++) override[i] = c
}
set(130, 131, 'N')
set(133, 133, 'N')
set(134, 134, 'P')
set(138, 143, 'N')
set(383, 388, 'N')
set(643, 645, 'N')
set(803, 807, 'N')
set(816, 816, 'P')
set(817, 821, 'N')
const tot = {},
  per = []
for (let i = 0; i < blocks.length - 1; i++) {
  const [s, c, n] = blocks[i]
  const e = blocks[i + 1][0] - 1
  per.push(`${s}-${e} ${c} ${n}`)
  for (let l = s; l <= e; l++) {
    const k = override[l] ?? c
    const t = src[l - 1].trim()
    const code = t && !/^(\/\/|\*|\/\*\*)/.test(t)
    tot[k] ??= { all: 0, code: 0 }
    tot[k].all++
    if (code) tot[k].code++
  }
}
tot.F.all++ // last line
console.log(per.join('\n'))
console.log(tot)
const want = new Set((process.argv[3] || '').split(','))
for (const set_ of [['A'], ['A', 'H']]) {
  const out = []
  for (let i = 0; i < blocks.length - 1; i++) {
    const [s, c] = blocks[i]
    if (set_.includes(c)) out.push(...src.slice(s - 1, blocks[i + 1][0] - 1))
  }
  fs.writeFileSync(set_.join('').toLowerCase() + '.js', out.join('\n'))
}
