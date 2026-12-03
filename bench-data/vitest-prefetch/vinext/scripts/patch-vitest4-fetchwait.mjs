// Timing-only instrumentation for Vitest 4.1.x, applied identically to every side.
// Vitest 4 records no per-file fetch time (Vitest 5's setupFetchDuration /
// collectFetchDuration), so this adds them:
//   - worker transport (startVitestModuleRunner chunk): each rpc fetch is wrapped; the
//     thread accumulates wall time with at least one fetch in flight
//     (globalThis.__benchFetchWait()), plus the number of rpc fetches.
//   - @vitest/runner collectTests: file.setupFetchDuration / file.collectFetchDuration are
//     the deltas of that accumulator over setup and over collect (import), and
//     file.benchFetches / benchPrefetchIssued / benchPrefetchUsed the deltas of the counters
//     (the prefetch counters are only set by a counting build used for verification).
//   node patch-vitest4-fetchwait.mjs <vitest package dir> <@vitest/runner package dir> [--revert]
import fs from 'node:fs'
import path from 'node:path'
const [vt, vr, flag] = process.argv.slice(2)
const pick = (dir, needle) => {
  const f = fs
    .readdirSync(dir)
    .map((f) => path.join(dir, f))
    .find(
      (f) => f.endsWith('.js') && fs.readFileSync(f, 'utf8').includes(needle),
    )
  if (!f) throw new Error(`not found: ${needle}`)
  return f
}
const targets = [
  [
    pick(path.join(vt, 'dist/chunks'), 'class VitestModuleRunner extends'),
    [
      [
        /(const result = await )(rpc\(\)\.fetch\(id, importer, environment\(\), options, otelCarrier\));/,
        '$1__bfWrap($2);',
      ],
      [
        /^/,
        'let __bfIn = 0, __bfSince = 0, __bfAcc = 0;\nglobalThis.__benchFetchWait = () => __bfAcc + (__bfIn ? performance.now() - __bfSince : 0);\nglobalThis.__benchFetches = 0;\nfunction __bfWrap(p) { globalThis.__benchFetches++; if (__bfIn++ === 0) __bfSince = performance.now(); return p.finally(() => { if (--__bfIn === 0) __bfAcc += performance.now() - __bfSince; }); }\n',
      ],
    ],
  ],
  [
    pick(
      path.join(vr, 'dist'),
      'file.collectDuration = now$1() - collectStart;',
    ),
    [
      [
        /(\t\t\t\tconst setupFiles = toArray\(config\.setupFiles\);\n)/,
        '$1\t\t\t\tconst __bw = () => globalThis.__benchFetchWait?.() ?? 0, __bc = () => [globalThis.__benchFetches ?? 0, globalThis.__benchPrefetchIssued ?? 0, globalThis.__benchPrefetchUsed ?? 0];\n\t\t\t\tconst __bc0 = __bc(); let __bw0 = __bw();\n',
      ],
      [
        /(\t\t\t\t\tfile\.setupDuration = setupEnd - setupStart;\n)/,
        '$1\t\t\t\t\tfile.setupFetchDuration = __bw() - __bw0;\n',
      ],
      [
        /(\t\t\t\tconst collectStart = now\$1\(\);\n)/,
        '$1\t\t\t\t__bw0 = __bw();\n',
      ],
      [
        /(\t\t\t\tfile\.collectDuration = now\$1\(\) - collectStart;\n)/,
        '$1\t\t\t\tfile.collectFetchDuration = __bw() - __bw0;\n\t\t\t\t{ const c = __bc(); file.benchFetches = c[0] - __bc0[0]; file.benchPrefetchIssued = c[1] - __bc0[1]; file.benchPrefetchUsed = c[2] - __bc0[2]; }\n',
      ],
    ],
  ],
]
for (const [file, edits] of targets) {
  const orig = `${file}.fw-orig`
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
  for (const [re, rep] of edits) {
    if (!re.test(src)) throw new Error(`anchor not found in ${file}: ${re}`)
    src = src.replace(re, rep)
  }
  fs.writeFileSync(file, src)
  console.log('patched', file)
}
