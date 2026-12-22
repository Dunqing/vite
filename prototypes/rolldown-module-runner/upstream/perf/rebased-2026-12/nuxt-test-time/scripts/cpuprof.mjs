// cpuprof.mjs <file.cpuprofile> [n]: self time by function and by url, plus inclusive time of functions
import fs from 'node:fs'
const p = JSON.parse(fs.readFileSync(process.argv[2]))
const n = +(process.argv[3] ?? 15)
const by = new Map(p.nodes.map((x) => [x.id, x]))
const self = new Map()
p.samples.forEach((id, i) =>
  self.set(id, (self.get(id) ?? 0) + (p.timeDeltas[i] ?? 0) / 1000),
)
const par = new Map()
for (const x of p.nodes) for (const c of x.children ?? []) par.set(c, x.id)
const S = {},
  I = {},
  U = {}
const key = (x) =>
  `${x.callFrame.functionName || '(anon)'} ${x.callFrame.url.split('/').slice(-3).join('/')}:${x.callFrame.lineNumber + 1}`
for (const [id, ms] of self) {
  let x = by.get(id)
  S[key(x)] = (S[key(x)] ?? 0) + ms
  U[x.callFrame.url.replace(/^.*node_modules\//, '')] =
    (U[x.callFrame.url.replace(/^.*node_modules\//, '')] ?? 0) + ms
  const seen = new Set()
  for (let y = id; y !== undefined; y = par.get(y)) {
    const k = key(by.get(y))
    if (!seen.has(k)) {
      seen.add(k)
      I[k] = (I[k] ?? 0) + ms
    }
  }
}
const top = (o, t) => {
  console.log('--', t)
  for (const [k, v] of Object.entries(o)
    .sort((a, b) => b[1] - a[1])
    .slice(0, n))
    console.log(v.toFixed(1).padStart(8), k.slice(0, 150))
}
top(S, 'self')
if (process.argv[4]) top(I, 'inclusive')
top(U, 'self by file')
