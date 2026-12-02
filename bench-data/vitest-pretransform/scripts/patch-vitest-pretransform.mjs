// Stops Vitest from forcing `preTransformRequests` off for its runner environments and server.
// Edits the installed Vitest dist in place by string replacement; --revert undoes it (idempotent both ways).
//   node patch-vitest-pretransform.mjs <vitest package dir> [--revert]
import fs from 'node:fs'
import path from 'node:path'
const [dir, flag] = process.argv.slice(2)
const chunks = path.join(dir, 'dist/chunks')
const pairs = [
  [
    'if (name !== "client" || !browserEnabled) environment.dev.preTransformRequests = false;',
    '/*bench-pt*/ void 0;',
  ],
  [
    'if (!isBrowserEnabled) server.preTransformRequests = false;',
    '/*bench-pt2*/ void 0;',
  ],
]
let n = 0
for (const f of fs
  .readdirSync(chunks)
  .map((f) => path.join(chunks, f))
  .filter((f) => f.endsWith('.js'))) {
  let src = fs.readFileSync(f, 'utf8'),
    out = src
  for (const [orig, patched] of pairs)
    out =
      flag === '--revert'
        ? out.replace(patched, orig)
        : out.replace(orig, patched)
  if (out !== src) {
    fs.writeFileSync(f, out)
    n++
  }
  for (const [, patched] of pairs) if (out.includes(patched)) n += 0
}
const all = fs
  .readdirSync(chunks)
  .filter((f) => f.endsWith('.js'))
  .map((f) => fs.readFileSync(path.join(chunks, f), 'utf8'))
  .join('\n')
const count = (all.match(/\/\*bench-pt2?\*\//g) || []).length
if (flag === '--revert' ? count !== 0 : count !== 2)
  throw new Error(`unexpected patch marker count ${count}`)
console.log(flag === '--revert' ? 'reverted' : 'patched', 'markers', count)
