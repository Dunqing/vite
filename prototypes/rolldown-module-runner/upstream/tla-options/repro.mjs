// node repro.mjs [side...]: every case on native ESM, on Rolldown's module runner (`runner`), on option B's prototype
// (`async`), and in the full build a page starts from (`build`). ROLLDOWN = a built packages/rolldown.
import { execFileSync } from 'node:child_process'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { fileURLToPath, pathToFileURL } from 'node:url'
import { cases } from './cases.mjs'
const ROLLDOWN = process.env.ROLLDOWN ?? '/home/user/rolldown/packages/rolldown'
const here = path.dirname(fileURLToPath(import.meta.url))
if (process.argv[2] === '--child') {
  const [, , , side, dir, roots] = process.argv
  globalThis.log = []
  process.on('unhandledRejection', (e) => log.push('unhandled ' + e.message))
  let load,
    close = () => {}
  if (side === 'native')
    load = (f) => import(pathToFileURL(path.join(dir, f)).href)
  else {
    const { dev } = await import(ROLLDOWN + '/dist/experimental-index.mjs')
    const runner = side === 'runner' || side === 'async'
    const engine = await dev(
      {
        input: path.join(dir, 'entry.js'),
        cwd: dir,
        platform: 'node',
        logLevel: 'silent',
        experimental: { devMode: { lazy: runner, moduleRunner: runner } },
      },
      { dir: path.join(dir, 'dist') },
      { watch: { skipWrite: false } },
    )
    close = () => engine.close()
    await engine.run()
    if (runner) {
      process.env.ROLLDOWN_MODULE_RUNNER_REAL =
        ROLLDOWN + '/dist/experimental-module-runner.mjs'
      const { ModuleRunner } = await import(
        side === 'async'
          ? './runner-async.mjs'
          : process.env.ROLLDOWN_MODULE_RUNNER_REAL
      )
      const r = new ModuleRunner({ transport: engine, root: dir })
      load = (f) => r.import(path.join(dir, f))
    } else
      load = () => import(pathToFileURL(path.join(dir, 'dist/entry.js')).href)
  }
  const out = await Promise.race([
    Promise.all(
      (side === 'build' ? ['entry.js'] : roots.split(',')).map((f) =>
        load(f).then(
          () => undefined,
          (e) => log.push('import failed: ' + e.message),
        ),
      ),
    ),
    new Promise((r) => setTimeout(r, 1500, 'hangs')),
  ])
  await new Promise((r) => setTimeout(r, 60))
  if (out === 'hangs') log.push('HANGS')
  fs.writeFileSync(path.join(dir, 'result.json'), JSON.stringify(log))
  process.exit()
}
const sides =
  process.argv.length > 2
    ? process.argv.slice(2)
    : ['native', 'runner', 'async', 'build']
let bad = 0
for (const [name, { roots = ['a.js'], ...files }] of Object.entries(cases)) {
  console.log(`\n${name}`)
  let native
  for (const side of sides) {
    const dir = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), 'tla-')))
    fs.writeFileSync(path.join(dir, 'package.json'), '{"type":"module"}')
    for (const f in files) fs.writeFileSync(path.join(dir, f), files[f])
    fs.writeFileSync(
      path.join(dir, 'entry.js'),
      side === 'build'
        ? roots.map((r) => `import './${r}';`).join('\n')
        : roots.map((r) => `import('./${r}');`).join('\n'),
    )
    let r
    try {
      execFileSync(
        process.execPath,
        [fileURLToPath(import.meta.url), '--child', side, dir, roots.join()],
        { stdio: 'pipe', timeout: 20000, cwd: here },
      )
      r = fs.readFileSync(path.join(dir, 'result.json'), 'utf8')
    } catch (e) {
      r =
        'CRASH ' +
        String(e.stderr ?? e)
          .split('\n')
          .filter((l) => /Error|error/.test(l))[0]
    }
    if (side === 'native') native = r
    const same = r === native
    console.log(
      `  ${side.padEnd(7)}${side === 'native' ? '      ' : same ? 'same  ' : 'DIFFERS'} ${r}`,
    )
    fs.rmSync(dir, { recursive: true, force: true })
  }
}
