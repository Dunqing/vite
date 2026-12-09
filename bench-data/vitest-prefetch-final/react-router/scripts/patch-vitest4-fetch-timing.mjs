// Measurement-only patch for Vitest 4.1.x, applied the same way on every side.
// Vitest 4.1 has no per-file fetch timings (5.x reports setupFetchDuration/collectFetchDuration).
// This adds them so scripts/phase.mjs works unchanged:
//   - worker transport (startVitestModuleRunner chunk): track the wall time during which at
//     least one `rpc().fetch` is in flight (union of intervals), plus call count and summed durations;
//   - @vitest/runner collectTests: reset before setup files, store the in-flight time of setup as
//     file.setupFetchDuration and of the test file import as file.collectFetchDuration
//     (plus *FetchCount and *FetchSum).
//   node patch-vitest4-fetch-timing.mjs <vitest package dir> <@vitest/runner package dir> [--revert]
import fs from 'node:fs'
import path from 'node:path'
const [vt, vr, flag] = process.argv.slice(2)
// match the backup (.ft-orig) when there is one, so --revert and re-patching find an already patched file
const find = (dir, needle) => {
  const src = (f) =>
    fs.readFileSync(fs.existsSync(`${f}.ft-orig`) ? `${f}.ft-orig` : f, 'utf8')
  const f = fs
    .readdirSync(dir)
    .map((f) => path.join(dir, f))
    .find((f) => f.endsWith('.js') && src(f).includes(needle))
  if (!f) throw new Error(`not found: ${needle}`)
  return f
}
const worker = find(
  path.join(vt, 'dist/chunks'),
  'const result = await rpc().fetch(id, importer, environment(), options, otelCarrier);',
)
const runner = find(
  path.join(vr, 'dist'),
  'async function collectTests(specs, runner)',
)
const FW = `(globalThis.__benchFW ??= { inflight: 0, since: 0, union: 0, sum: 0, count: 0, snap() { const n = performance.now(); const u = this.union + (this.inflight ? n - this.since : 0); return { union: u, sum: this.sum, count: this.count }; }, reset() { this.union = 0; this.sum = 0; this.count = 0; this.since = performance.now(); } })`
const edits = {
  [worker]: [
    [
      'const result = await rpc().fetch(id, importer, environment(), options, otelCarrier);',
      `const __fw = ${FW}; const __t0 = performance.now(); if (__fw.inflight++ === 0) __fw.since = __t0; __fw.count++;\n\t\t\t\t\tlet result; try { result = await rpc().fetch(id, importer, environment(), options, otelCarrier); } finally { const __t1 = performance.now(); __fw.sum += __t1 - __t0; if (--__fw.inflight === 0) __fw.union += __t1 - __fw.since; }`,
    ],
  ],
  [runner]: [
    [
      '\t\t\t\tconst setupFiles = toArray(config.setupFiles);\n',
      `\t\t\t\tconst __fw = ${FW}; __fw.reset();\n\t\t\t\tconst setupFiles = toArray(config.setupFiles);\n`,
    ],
    [
      '\t\t\t\tconst collectStart = now$1();\n',
      '\t\t\t\t{ const s = __fw.snap(); file.setupFetchDuration = s.union; file.setupFetchCount = s.count; file.setupFetchSum = s.sum; __fw.reset(); }\n\t\t\t\tconst collectStart = now$1();\n',
    ],
    [
      '\t\t\t\tfile.collectDuration = now$1() - collectStart;\n',
      '\t\t\t\tfile.collectDuration = now$1() - collectStart;\n\t\t\t\t{ const s = __fw.snap(); file.collectFetchDuration = s.union; file.collectFetchCount = s.count; file.collectFetchSum = s.sum; }\n',
    ],
  ],
}
for (const [file, list] of Object.entries(edits)) {
  const orig = `${file}.ft-orig`
  if (flag === '--revert') {
    if (fs.existsSync(orig)) {
      fs.copyFileSync(orig, file)
      fs.unlinkSync(orig)
    }
    console.log('reverted', file)
    continue
  }
  if (!fs.existsSync(orig)) fs.copyFileSync(file, orig)
  let src = fs.readFileSync(orig, 'utf8')
  for (const [a, b] of list) {
    if (src.split(a).length !== 2)
      throw new Error(`anchor not found once in ${file}: ${JSON.stringify(a)}`)
    src = src.replace(a, b)
  }
  fs.writeFileSync(file, src)
  console.log('patched', file)
}
