// One guarded line in #12149's server RPC, so a check run can confirm the lazyImports loader is in use:
// with V12149_TRACE=1 each fetchModuleGraph call prints "[v12149] fetchModuleGraph <url>" to stderr.
//   node patch-vitest-trace.mjs <vitest package dir>
import fs from 'node:fs'
import path from 'node:path'
const chunks = path.join(process.argv[2], 'dist/chunks')
const anchor =
  '\t\tasync fetchModuleGraph(url, importer, environmentName, options) {\n'
for (const f of fs.readdirSync(chunks)) {
  const file = path.join(chunks, f)
  const src = fs.readFileSync(file, 'utf8')
  if (!src.includes(anchor) || src.includes('[v12149]')) continue
  fs.writeFileSync(
    file,
    src.replace(
      anchor,
      `${anchor}\t\t\tif (process.env.V12149_TRACE) console.error("[v12149] fetchModuleGraph", url);\n`,
    ),
  )
  console.log('patched', f)
}
