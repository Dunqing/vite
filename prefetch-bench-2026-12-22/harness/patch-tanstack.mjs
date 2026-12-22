// Vitest 4.1 passthrough for Vite's `staticImports` (fetchModule result field
// added by the module runner prefetch). Vitest rebuilds fetch results without
// it in three places, and its fs module cache doesn't store it:
//   1. getCachedResult (forks pool tmp copies, fs cache writes): copy the field;
//   2. a module already read from the fs cache in this process: return the
//      stored list;
//   3. an fs cache hit: return the list saved in the cache entry's metadata;
//   4. the fs cache entry metadata: save and read the list.
// Patches the installed Vitest's dist in place; --revert restores it.
//   node patch-vitest4-static-imports.mjs <vitest package dir> [--revert]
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
  // 1
  [
    /(function getCachedResult\(result, tmp\) \{\n\treturn \{\n)/,
    '$1\t\tstaticImports: result.staticImports,\n',
  ],
  // 2
  [
    /(\t\tif \(moduleGraphModule\.transformResult\?\.__vitestTmp\) return \{\n\t\t\tcached: true,\n)/,
    '$1\t\t\tstaticImports: moduleGraphModule.transformResult.__vitestStaticImports,\n',
  ],
  [
    /(\t\t\tssr: true,\n\t\t\t__vitestTmp: cachePath\n)/,
    '\t\t\t__vitestStaticImports: cachedModule.staticImports,\n$1',
  ],
  // 3
  [
    /(\t\treturn \{\n\t\t\tcached: true,\n\t\t\tfile: cachedModule\.file,\n)/,
    '$1\t\t\tstaticImports: cachedModule.staticImports,\n',
  ],
  // 4
  [
    /(\t\t\timportedUrls: meta\.importedUrls,\n)/,
    '$1\t\t\tstaticImports: meta.staticImports,\n',
  ],
  [
    /(\t\t\t\timportedUrls,\n\t\t\t\tmappings\n)/,
    '\t\t\t\tstaticImports: fetchResult.staticImports,\n$1',
  ],
]
for (const [re, rep] of edits) {
  if ((src.match(new RegExp(re.source, 'g')) || []).length !== 1)
    throw new Error(`anchor not found once: ${re}`)
  src = src.replace(re, rep)
}
fs.writeFileSync(file, src)
console.log('patched', file)
