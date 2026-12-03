// Vitest 4.1.x passthrough for Vite's `staticImports` (P side only).
// Vitest rebuilds fetch results in its forks-pool tmp copies (on by default,
// even with the fs module cache off) and in `experimental.fsModuleCache`, and
// drops the field. This keeps it on all three rebuilt results and stores it in
// the fs cache entry. Patches the installed dist in place; --revert restores it.
//   node patch-vitest4-static-imports.mjs <vitest package dir> [--revert]
import fs from 'node:fs'
import path from 'node:path'
const [dir, flag] = process.argv.slice(2)
const chunks = path.join(dir, 'dist/chunks')
const file = fs
  .readdirSync(chunks)
  .map((f) => path.join(chunks, f))
  .find(
    (f) =>
      f.endsWith('.js') &&
      fs
        .readFileSync(f, 'utf8')
        .includes('function getCachedResult(result, tmp)'),
  )
if (!file) throw new Error('getCachedResult not found')
const orig = `${file}.si-orig`
if (flag === '--revert') {
  if (fs.existsSync(orig)) {
    fs.rmSync(file)
    fs.copyFileSync(orig, file)
    fs.unlinkSync(orig)
  }
  console.log('reverted', file)
  process.exit(0)
}
if (!fs.existsSync(orig)) fs.copyFileSync(file, orig)
let src = fs.readFileSync(orig, 'utf8')
const edits = [
  // 1. tmp copy / fs cache miss: the fresh result from Vite
  [
    /(function getCachedResult\(result, tmp\) \{\n\treturn \{\n)/,
    '$1\t\tstaticImports: result.staticImports /*si4*/,\n',
  ],
  // 2. module already in the graph with a tmp/cache file
  [
    /(if \(moduleGraphModule\.transformResult\?\.__vitestTmp\) return \{\n\t\t\tcached: true,\n)/,
    '$1\t\t\tstaticImports: moduleGraphModule.transformResult.deps ?? moduleGraphModule.transformResult.__vitestStaticImports /*si4*/,\n',
  ],
  // 3. fs cache hit: keep it on the graph node for (2), and return it
  [
    /(\t\t\tssr: true,\n\t\t\t__vitestTmp: cachePath\n)/,
    '\t\t\t__vitestStaticImports: cachedModule.staticImports /*si4*/,\n$1',
  ],
  [
    /(\t\treturn \{\n\t\t\tcached: true,\n\t\t\tfile: cachedModule\.file,\n)/,
    '$1\t\t\tstaticImports: cachedModule.staticImports /*si4*/,\n',
  ],
  // 4. fs cache read and write: store it with the entry's metadata
  [
    /(\t\t\timportedUrls: meta\.importedUrls,\n)/,
    '$1\t\t\tstaticImports: meta.staticImports /*si4*/,\n',
  ],
  [
    /(\t\t\t\turl: fetchResult\.url,\n\t\t\t\timportedUrls,\n)/,
    '$1\t\t\t\tstaticImports: fetchResult.staticImports /*si4*/,\n',
  ],
]
for (const [re, rep] of edits) {
  if (!re.test(src)) throw new Error(`anchor not found: ${re}`)
  src = src.replace(re, rep)
}
fs.rmSync(file)
fs.writeFileSync(file, src) // new inode: pnpm hardlinks the store
console.log('patched', file)
