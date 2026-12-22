// Vitest 4.1.x passthrough for Vite's `staticImports` fetchModule field.
// Vitest rebuilds code results as `{ cached: true, tmp }` (tmp-file copies for the forks pool,
// and every `experimental.fsModuleCache` hit), which drops the field. This keeps it:
//   1. getCachedResult(): copy `staticImports` from the Vite result (fresh transforms).
//   2. fs cache file metadata: save and read `staticImports`.
//   3. fs cache hit: put it on the rebuilt transformResult as `deps` and return it; a later hit
//      in the same process (`__vitestTmp`) returns `transformResult.deps`.
// Patches the installed Vitest's dist in place; --revert restores it.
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
    fs.copyFileSync(orig, file)
    fs.unlinkSync(orig)
  }
  console.log('reverted', file)
  process.exit(0)
}
if (!fs.existsSync(orig)) fs.copyFileSync(file, orig)
let src = fs.readFileSync(orig, 'utf8')
const edits = [
  // 1. fresh transform -> { cached, tmp }
  [
    'function getCachedResult(result, tmp) {\n\treturn {\n\t\tcached: true,\n',
    'function getCachedResult(result, tmp) {\n\treturn {\n\t\tcached: true,\n\t\tstaticImports: result.staticImports,\n',
  ],
  // 2. fs cache: save
  [
    '\t\t\t\turl: fetchResult.url,\n\t\t\t\timportedUrls,\n',
    '\t\t\t\turl: fetchResult.url,\n\t\t\t\tstaticImports: fetchResult.staticImports,\n\t\t\t\timportedUrls,\n',
  ],
  // 2. fs cache: read
  [
    '\t\t\timportedUrls: meta.importedUrls,\n\t\t\tmappings: meta.mappings\n',
    '\t\t\tstaticImports: meta.staticImports,\n\t\t\timportedUrls: meta.importedUrls,\n\t\t\tmappings: meta.mappings\n',
  ],
  // 3. fs cache hit already in the module graph
  [
    '\t\tif (moduleGraphModule.transformResult?.__vitestTmp) return {\n\t\t\tcached: true,\n',
    '\t\tif (moduleGraphModule.transformResult?.__vitestTmp) return {\n\t\t\tcached: true,\n\t\t\tstaticImports: moduleGraphModule.transformResult.deps,\n',
  ],
  // 3. fs cache hit: rebuilt transformResult
  [
    '\t\t\tssr: true,\n\t\t\t__vitestTmp: cachePath\n',
    '\t\t\tssr: true,\n\t\t\tdeps: cachedModule.staticImports,\n\t\t\t__vitestTmp: cachePath\n',
  ],
  // 3. fs cache hit: result
  [
    '\t\treturn {\n\t\t\tcached: true,\n\t\t\tfile: cachedModule.file,\n',
    '\t\treturn {\n\t\t\tcached: true,\n\t\t\tstaticImports: cachedModule.staticImports,\n\t\t\tfile: cachedModule.file,\n',
  ],
]
for (const [a, b] of edits) {
  if (src.split(a).length !== 2)
    throw new Error(`anchor not found once: ${JSON.stringify(a)}`)
  src = src.replace(a, b)
}
fs.writeFileSync(file, src)
console.log('patched', file)
