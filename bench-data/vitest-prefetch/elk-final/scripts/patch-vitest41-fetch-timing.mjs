// Bench-only instrumentation for Vitest 4.1.11, applied to every side.
// Backports Vitest 5.1's per-file fetch wait (setupFetchDuration / collectFetchDuration):
// the worker's time blocked on fetchModule round trips, measured as the union of in-flight
// intervals. 4.1 has no such counter, so phase.mjs could not split load into fetch and import.
//   node patch-vitest41-fetch-timing.mjs <vitest dir> <@vitest/runner dir> [--revert]
import fs from 'node:fs'
import path from 'node:path'
const [vt, rn, flag] = process.argv.slice(2)
const find = (dir, needle) => {
  const src = (f) =>
    fs.readFileSync(fs.existsSync(`${f}.ft-orig`) ? `${f}.ft-orig` : f, 'utf8')
  const f = fs
    .readdirSync(dir)
    .map((x) => path.join(dir, x))
    .find((f) => f.endsWith('.js') && src(f).includes(needle))
  if (!f) throw new Error(`not found: ${needle}`)
  return f
}
const files = [
  [
    find(
      path.join(vt, 'dist/chunks'),
      'const result = await rpc().fetch(id, importer, environment(), options, otelCarrier);',
    ),
    [
      [
        'const result = await rpc().fetch(id, importer, environment(), options, otelCarrier);',
        'const result = await __benchTrackFetch(rpc().fetch(id, importer, environment(), options, otelCarrier));',
      ],
      [
        /$/,
        '\n// bench-fetch-timing\nlet __benchInflight = 0, __benchBusyStart = 0;\nglobalThis.__benchFetchMs ??= 0;\nasync function __benchTrackFetch(p) {\n\tif (__benchInflight++ === 0) __benchBusyStart = performance.now();\n\ttry { return await p; } finally { if (--__benchInflight === 0) globalThis.__benchFetchMs += performance.now() - __benchBusyStart; }\n}\n',
      ],
    ],
  ],
  [
    find(
      path.join(rn, 'dist'),
      'file.collectDuration = now$1() - collectStart;',
    ),
    [
      [
        '\t\t\t\tconst setupFiles = toArray(config.setupFiles);\n',
        '\t\t\t\tconst setupFiles = toArray(config.setupFiles);\n\t\t\t\tconst __bf0 = globalThis.__benchFetchMs ?? 0; // bench-fetch-timing\n',
      ],
      [
        '\t\t\t\tconst collectStart = now$1();\n\t\t\t\tawait runner.importFile(filepath, "collect");',
        '\t\t\t\tconst __bf1 = globalThis.__benchFetchMs ?? 0;\n\t\t\t\tfile.setupFetchDuration = __bf1 - __bf0;\n\t\t\t\tconst collectStart = now$1();\n\t\t\t\tawait runner.importFile(filepath, "collect");',
      ],
      [
        '\t\t\t\tfile.collectDuration = now$1() - collectStart;\n',
        '\t\t\t\tfile.collectDuration = now$1() - collectStart;\n\t\t\t\tfile.collectFetchDuration = (globalThis.__benchFetchMs ?? 0) - __bf1;\n',
      ],
    ],
  ],
]
for (const [file, edits] of files) {
  const orig = `${file}.ft-orig`
  if (flag === '--revert') {
    if (fs.existsSync(orig)) {
      fs.copyFileSync(orig, file)
      fs.unlinkSync(orig)
    }
    continue
  }
  if (!fs.existsSync(orig)) fs.copyFileSync(file, orig)
  let src = fs.readFileSync(orig, 'utf8')
  for (const [a, b] of edits) {
    if (typeof a === 'string' && src.split(a).length !== 2)
      throw new Error(`anchor not unique/found in ${file}: ${a}`)
    src = src.replace(a, b)
  }
  fs.writeFileSync(file, src)
}
console.log(
  flag === '--revert' ? 'reverted' : 'patched',
  files.map((f) => f[0]).join(' '),
)
