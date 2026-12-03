// Verification only (never applied during measured runs): adds counters to a P1 build's
// dist/node/module-runner.js. Each worker writes {issued, used} to <outdir>/<pid> on every event
// (forks workers are killed without an `exit` event). issued = prefetches started in
// prefetchImports, used = prefetched modules taken by an import in takePrefetched.
//   node count-prefetch.mjs <module-runner.js> <outdir>   (back up the file first; restore after)
import fs from 'node:fs'
const [file, outdir] = process.argv.slice(2)
let s = fs.readFileSync(file, 'utf8')
const a = `(this.debug?.("[module runner] prefetching", url),`
const b = `if (mod?.meta && this.evaluatedModules.getModuleByUrl(url) === mod) return mod;`
if (!s.includes(a) || !s.includes(b)) throw new Error('anchor not found')
s = s.replace(a, `(globalThis.__pfw("issued"), ` + a.slice(1))
s = s.replace(
  b,
  b.replace('return mod;', 'return globalThis.__pfw("used"), mod;'),
)
s =
  `globalThis.__pfw ??= (k)=>{ const c=(globalThis.__pfc ??= {issued:0,used:0}); c[k]++; process.getBuiltinModule("node:fs").writeFileSync(${JSON.stringify(outdir + '/')}+process.pid, JSON.stringify(c)) };\n` +
  s
fs.writeFileSync(file, s)
