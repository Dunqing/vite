// Vitest 4.1.11 passthrough for Vite's `staticImports` fetchModule field (B side only).
// Vitest's server-side fetcher rebuilds results that it writes to a tmp/cache file
// (getCachedResult), and its experimental fs module cache stores and returns only
// id/url/file/importedUrls, so the field never reaches the worker's ModuleRunner.
// Changes (all in the cli-api chunk):
//  1. getCachedResult: copy result.staticImports (tmp-file path, used on every run).
//  2. fs cache save: store fetchResult.staticImports in the cache entry's metadata.
//  3. fs cache read: return meta.staticImports.
//  4-6. ModuleFetcher.getCachedModule: return it on a cache hit, and keep it on the
//     module graph node's transformResult for the in-memory (__vitestTmp) hit.
//   node patch-vitest41-static-imports.mjs <vitest dir> [--revert]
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
  [
    'function getCachedResult(result, tmp) {\n\treturn {\n',
    'function getCachedResult(result, tmp) {\n\treturn {\n\t\tstaticImports: result.staticImports,\n',
  ],
  [
    '\t\t\t\timportedUrls,\n\t\t\t\tmappings\n\t\t\t};',
    '\t\t\t\timportedUrls,\n\t\t\t\tstaticImports: fetchResult.staticImports,\n\t\t\t\tmappings\n\t\t\t};',
  ],
  [
    '\t\t\timportedUrls: meta.importedUrls,\n',
    '\t\t\timportedUrls: meta.importedUrls,\n\t\t\tstaticImports: meta.staticImports,\n',
  ],
  [
    '\t\t\ttmp: moduleGraphModule.transformResult.__vitestTmp,\n',
    '\t\t\ttmp: moduleGraphModule.transformResult.__vitestTmp,\n\t\t\tstaticImports: moduleGraphModule.transformResult.__vitestStaticImports,\n',
  ],
  [
    '\t\t\t__vitestTmp: cachePath\n\t\t};',
    '\t\t\t__vitestTmp: cachePath,\n\t\t\t__vitestStaticImports: cachedModule.staticImports\n\t\t};',
  ],
  [
    '\t\t\ttmp: cachePath,\n\t\t\turl: cachedModule.url,\n',
    '\t\t\ttmp: cachePath,\n\t\t\turl: cachedModule.url,\n\t\t\tstaticImports: cachedModule.staticImports,\n',
  ],
]
for (const [a, b] of edits) {
  if (src.split(a).length !== 2)
    throw new Error(`anchor not unique/found: ${a}`)
  src = src.replace(a, b)
}
fs.writeFileSync(file, src)
console.log('patched', file)
