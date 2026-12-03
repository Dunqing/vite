// Vitest 4.1.x: let its runner run Rolldown dev bundles (Vite env `isBundled`).
// 1. VitestModuleRunner passes `rolldownRuntime` to Vite's ModuleRunner when VITEST_ROLLDOWN_RUNTIME=1.
// 2. VitestModuleEvaluator passes `__rolldown_runtime__` to the module function.
//   node patch-vitest4-rolldown-runtime.mjs <vitest package dir> [--revert]
import fs from 'node:fs'
import path from 'node:path'
const [dir, flag] = process.argv.slice(2)
const chunks = path.join(dir, 'dist/chunks')
const runner = fs
  .readdirSync(chunks)
  .map((f) => path.join(chunks, f))
  .find(
    (f) =>
      f.endsWith('.js') &&
      fs.readFileSync(f, 'utf8').includes('class VitestModuleRunner extends'),
  )
const evaluator = path.join(dir, 'dist/module-evaluator.js')
const edits = [
  [
    runner,
    'createImportMeta: vitestOptions.createImportMeta\n\t\t}, options.evaluator);',
    'createImportMeta: vitestOptions.createImportMeta,\n\t\t\trolldownRuntime: process.env.VITEST_ROLLDOWN_RUNTIME === "1" /*rr4*/\n\t\t}, options.evaluator);',
  ],
  [
    evaluator,
    '\t\t\t"__vite_ssr_exportName__"\n\t\t];',
    '\t\t\t"__vite_ssr_exportName__",\n\t\t\t"__rolldown_runtime__" /*rr4*/\n\t\t];',
  ],
  [
    evaluator,
    '\t\t\t\t})),\n\t\t\t\tcjsGlobals.__filename,',
    '\t\t\t\t})),\n\t\t\t\tcontext.__rolldown_runtime__ /*rr4*/,\n\t\t\t\tcjsGlobals.__filename,',
  ],
]
for (const file of new Set(edits.map((e) => e[0]))) {
  const orig = `${file}.rr-orig`
  if (flag === '--revert') {
    if (fs.existsSync(orig)) {
      fs.rmSync(file)
      fs.copyFileSync(orig, file)
      fs.unlinkSync(orig)
    }
    continue
  }
  if (!fs.existsSync(orig)) fs.copyFileSync(file, orig)
  let src = fs.readFileSync(orig, 'utf8')
  for (const [f, from, to] of edits) {
    if (f !== file) continue
    if (!src.includes(from))
      throw new Error(`anchor not found in ${file}: ${from}`)
    src = src.replace(from, to)
  }
  fs.rmSync(file) // fresh inode: pnpm hardlinks store files
  fs.writeFileSync(file, src)
  console.log('patched', file)
}
