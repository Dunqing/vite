// Measurement only, applied identically to every side: Vitest 4.1.x records no
// per-file fetch time (5.x has setupFetchDuration/collectFetchDuration). This
// tracks the worker's fetch-busy time: wall time with at least one fetch RPC in
// flight (overlapping fetches count once), and stores the part spent during
// collection as file.collectFetchDuration, which phase.mjs reads.
//   node patch-vitest4-fetch-timing.mjs <vitest dir> <@vitest/runner dir> [--revert]
import fs from 'node:fs'
import path from 'node:path'
const [vt, rn, flag] = process.argv.slice(2)
const find = (d, s) => {
  const f = fs
    .readdirSync(d)
    .map((x) => path.join(d, x))
    .find(
      (f) =>
        f.endsWith('.js') &&
        (fs.readFileSync(f, 'utf8').includes(s) ||
          fs.existsSync(f + '.ft-orig')),
    )
  if (!f) throw new Error('not found: ' + s)
  return f
}
const targets = [
  [
    find(
      path.join(vt, 'dist/chunks'),
      'const result = await rpc().fetch(id, importer, environment(), options, otelCarrier);',
    ),
    [
      [
        /(\t+)const result = await rpc\(\)\.fetch\(id, importer, environment\(\), options, otelCarrier\);\n/,
        '$1const __bf = globalThis.__benchFetch ??= { n: 0, t0: 0, acc: 0, busy() { return this.acc + (this.n ? performance.now() - this.t0 : 0) } } /*bench-ft*/;\n$1if (__bf.n++ === 0) __bf.t0 = performance.now();\n$1let result; try { result = await rpc().fetch(id, importer, environment(), options, otelCarrier); } finally { if (--__bf.n === 0) __bf.acc += performance.now() - __bf.t0; }\n',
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
        /(\t+)const collectStart = now\$1\(\);\n/,
        '$1const collectStart = now$$1(); const __bf0 = globalThis.__benchFetch?.busy() ?? 0 /*bench-ft*/;\n',
      ],
      [
        /(\t+)file\.collectDuration = now\$1\(\) - collectStart;\n/,
        '$1file.collectDuration = now$$1() - collectStart;\n$1file.collectFetchDuration = (globalThis.__benchFetch?.busy() ?? 0) - __bf0;\n',
      ],
    ],
  ],
]
for (const [file, edits] of targets) {
  const orig = `${file}.ft-orig`
  if (flag === '--revert') {
    if (fs.existsSync(orig)) {
      fs.rmSync(file)
      fs.copyFileSync(orig, file)
      fs.unlinkSync(orig)
    }
    console.log('reverted', file)
    continue
  }
  if (!fs.existsSync(orig)) fs.copyFileSync(file, orig)
  let src = fs.readFileSync(orig, 'utf8')
  for (const [re, rep] of edits) {
    if (!re.test(src)) throw new Error(`anchor not found: ${re} in ${file}`)
    src = src.replace(re, rep)
  }
  fs.rmSync(file)
  fs.writeFileSync(file, src) // new inode: pnpm hardlinks the store; console.log('patched', file)
}
