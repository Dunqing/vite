// Vitest-side passthrough for Vite's `staticImports` (needed while Vitest's
// fs module cache rebuilds fetch results without it). Patches the installed
// Vitest's dist in place; --revert restores it.
//   node patch-vitest-static-imports.mjs <vitest package dir> [--revert]
import fs from 'node:fs'
import path from 'node:path'
const [dir, flag] = process.argv.slice(2)
const chunks = path.join(dir, 'dist/chunks')
const file = fs
  .readdirSync(chunks)
  .map((f) => path.join(chunks, f))
  .find((f) =>
    fs
      .readFileSync(f, 'utf8')
      .includes('function getCachedResult(result, tmp)'),
  )
if (!file) throw new Error('getCachedResult not found')
const orig = `${file}.si-orig`
if (flag === '--revert') {
  if (fs.existsSync(orig)) {
    fs.copyFileSync(orig, file)
    fs.unlinkSync(orig)
  }
  console.log('reverted', file)
  process.exit(0)
}
if (!fs.existsSync(orig)) fs.copyFileSync(file, orig)
let src = fs.readFileSync(orig, 'utf8')
const edits = [
  [
    /(function getCachedResult\(result, tmp\) \{\n\treturn \{\n)/,
    '$1\t\tstaticImports: result.staticImports,\n',
  ],
  [
    /(\t\t\treturn \{\n\t\t\t\tcached: true,\n\t\t\t\tfile: moduleGraphModule\.file,\n)/,
    '$1\t\t\t\tstaticImports: moduleGraphModule.transformResult.deps,\n',
  ],
  [
    /(\t\treturn \{\n\t\t\tcached: true,\n\t\t\tfile: cachedModule\.file,\n)/,
    '$1\t\t\tstaticImports: cachedModule.deps,\n',
  ],
]
for (const [re, rep] of edits) {
  if (!re.test(src)) throw new Error(`anchor not found: ${re}`)
  src = src.replace(re, rep)
}
fs.rmSync(file)
fs.writeFileSync(file, src) // fresh inode: pnpm hardlinks store files
console.log('patched', file)
