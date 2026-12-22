// incl.mjs <regex on "function url"> <profiles...>: ms with a matching frame on the stack, and GC / total busy
import fs from 'node:fs'
const re = new RegExp(process.argv[2])
for (const f of process.argv.slice(3)) {
  const p = JSON.parse(fs.readFileSync(f))
  const by = new Map(p.nodes.map((x) => [x.id, x]))
  const par = new Map()
  for (const x of p.nodes) for (const c of x.children ?? []) par.set(c, x.id)
  let m = 0,
    gc = 0,
    busy = 0
  p.samples.forEach((id, i) => {
    const ms = p.timeDeltas[i] / 1000
    const n = by.get(id).callFrame.functionName
    if (n === '(idle)') return
    busy += ms
    if (n === '(garbage collector)') gc += ms
    for (let y = id; y !== undefined; y = par.get(y)) {
      const c = by.get(y).callFrame
      if (re.test(`${c.functionName} ${c.url}`)) {
        m += ms
        break
      }
    }
  })
  console.log(
    f.split('/').slice(-2).join('/').padEnd(40),
    'match',
    m.toFixed(1),
    'gc',
    gc.toFixed(1),
    'busy',
    busy.toFixed(1),
  )
}
