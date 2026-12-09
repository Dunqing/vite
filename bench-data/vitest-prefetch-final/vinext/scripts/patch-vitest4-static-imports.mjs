// Vitest 4.1.x passthrough for Vite's `staticImports` when `experimental.fsModuleCache`
// is on. With the fs cache off (Vitest 4's default) the fetch result reaches the worker
// unchanged and no patch is needed. With it on, Vitest rebuilds the result as
// `{ cached, file, id, tmp, url, invalidate }` and its cache file does not store imports,
// so this patch (6 edits in the ModuleFetcher / FileSystemModuleCache chunk):
//   1. getCachedResult(): keeps result.staticImports;
//   2. FileSystemModuleCache saveCachedModule() / getCachedModule(): store
//      fetchResult.staticImports in the cache file's metadata and read them back;
//   3. getCachedModule(), module read from disk: returns the stored staticImports and keeps
//      them on the module graph node's transformResult (`__vitestStaticImports`);
//   4. getCachedModule(), node already loaded from the cache in this run: returns them.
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
  [
    /(function getCachedResult\(result, tmp\) \{\n\treturn \{\n)/,
    '$1\t\tstaticImports: result.staticImports,\n',
  ],
  [
    /(\t\t\t\turl: fetchResult\.url,\n\t\t\t\timportedUrls,\n)/,
    '$1\t\t\t\tstaticImports: fetchResult.staticImports,\n',
  ],
  [
    /(\t\t\timportedUrls: meta\.importedUrls,\n)/,
    '$1\t\t\tstaticImports: meta.staticImports,\n',
  ],
  [
    /(\t\t\tssr: true,\n\t\t\t__vitestTmp: cachePath\n)/,
    '\t\t\t__vitestStaticImports: cachedModule.staticImports,\n$1',
  ],
  [
    /(\t\treturn \{\n\t\t\tcached: true,\n\t\t\tfile: cachedModule\.file,\n)/,
    '$1\t\t\tstaticImports: cachedModule.staticImports,\n',
  ],
  [
    /(\t\t\tcached: true,\n\t\t\tfile: moduleGraphModule\.file,\n)/,
    '$1\t\t\tstaticImports: moduleGraphModule.transformResult.__vitestStaticImports ?? moduleGraphModule.transformResult.deps,\n',
  ],
]
for (const [re, rep] of edits) {
  if (!re.test(src)) throw new Error(`anchor not found: ${re}`)
  src = src.replace(re, rep)
}
fs.writeFileSync(file, src)
console.log('patched', file)
