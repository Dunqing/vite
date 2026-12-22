// Payload files and line maps through real Vitest runs, with classic Vitest as the reference:
//   node --test tests/payloads.test.mjs
// Copies payload-fixture to /home/user/w/payload-fixture-<pid> next to the harness's builds.
import assert from 'node:assert/strict'
import { spawn } from 'node:child_process'
import fs from 'node:fs'
import path from 'node:path'
import { after, before, test } from 'node:test'
import { setTimeout as sleep } from 'node:timers/promises'

const W = process.env.HARNESS_DIR ?? '/home/user/w'
const RD = process.env.ROLLDOWN_DIR ?? '/home/user/rolldown/packages/rolldown'
const root = path.join(W, `payload-fixture-${process.pid}`)
const tmp = path.join(root, 'tmp')
const PREFIX = 'vitest-rolldown-payloads-'
const payloadDirs = () =>
  fs.readdirSync(tmp).filter((n) => n.startsWith(PREFIX))

function setup() {
  fs.rmSync(path.join(root, 'src'), { recursive: true, force: true })
  fs.cpSync(path.join(import.meta.dirname, 'payload-fixture'), root, {
    recursive: true,
  })
  // absolute, as the copy is not next to the harness
  const config = path.join(root, 'vitest.config.mjs')
  fs.writeFileSync(
    config,
    fs
      .readFileSync(config, 'utf8')
      .replace(
        /'\.\.[^']*'/,
        JSON.stringify(path.join(import.meta.dirname, '../runner-config.mjs')),
      ),
  )
  // more than 64 KB, before the modules that throw
  for (const [file, name] of [
    ['big', 'table'],
    ['late-big', 'late'],
  ])
    fs.writeFileSync(
      path.join(root, `src/${file}.ts`),
      `export const ${name}: string[] = []\n` +
        Array.from(
          { length: 3000 },
          (_, i) => `${name}.push(\`row ${i} – é\`)`,
        ).join('\n') +
        '\n',
    )
}
before(() => {
  fs.mkdirSync(path.join(root, 'node_modules/@vitest'), { recursive: true })
  fs.mkdirSync(tmp)
  fs.symlinkSync(
    path.join(W, 'vitest/packages/vitest'),
    path.join(root, 'node_modules/vitest'),
  )
  fs.symlinkSync(
    path.join(W, 'vitest/packages/coverage-v8'),
    path.join(root, 'node_modules/@vitest/coverage-v8'),
  )
  fs.symlinkSync(
    path.join(W, 'vite-M/packages/vite'),
    path.join(root, 'node_modules/vite'),
  )
  setup()
})
after(() => fs.rmSync(root, { recursive: true, force: true }))

function start(side, args, env = {}, script, cwd = root) {
  const child = spawn(
    process.execPath,
    script
      ? [script]
      : [path.join(W, 'vitest/packages/vitest/vitest.mjs'), 'run', ...args],
    {
      cwd,
      env: {
        ...process.env,
        TMPDIR: tmp,
        NO_COLOR: '1',
        CI: '',
        GITHUB_ACTIONS: '',
        AI_AGENT: '',
        VITEST_ROLLDOWN_MODULE_RUNNER: side === 'N' ? '1' : '0',
        ROLLDOWN_MODULE_RUNNER_PATH: path.join(
          RD,
          'dist/experimental-module-runner.mjs',
        ),
        ...env,
      },
    },
  )
  let output = ''
  child.stdout.on('data', (d) => (output += d))
  child.stderr.on('data', (d) => (output += d))
  const done = new Promise((resolve) =>
    child.on('close', (code) => resolve({ code, output })),
  )
  return { child, done }
}
const run = (...args) => start(...args).done
async function pass(...args) {
  const { code, output } = await run(...args)
  assert.equal(code, 0, output)
  return output
}
const VARIANTS = {
  both: {},
  'files only': { RMR_LINE_MAPS: '0' },
  'lines only': { RMR_PAYLOAD_FILES: '0' },
  neither: { RMR_PAYLOAD_FILES: '0', RMR_LINE_MAPS: '0' },
}

test('stacks and mock importers on classic', () =>
  pass('C', ['stack.test', 'mock.test']))
for (const [name, env] of Object.entries(VARIANTS)) {
  test(`stacks and mock importers: ${name}`, () =>
    pass('N', ['stack.test', 'mock.test'], env))
  test(`threads: ${name}`, () =>
    pass('N', ['stack.test', 'mock.test'], { ...env, FIXTURE_POOL: 'threads' }))
}
test('one worker for all files (isolate: false)', async (t) => {
  for (const [side, name, env] of [
    ['C', 'classic', {}],
    ...Object.entries(VARIANTS).map((v) => ['N', ...v]),
  ])
    await t.test(name, () =>
      pass(side, ['stack.test', 'mock.test'], { ...env, FIXTURE_ISOLATE: '0' }),
    )
})

test('the stacks of a second test file in one worker', async () => {
  for (const [side, env] of [
    ['C', {}],
    ...Object.values(VARIANTS).map((v) => ['N', v]),
  ])
    await pass(side, ['stack.test', 'stack-again'], {
      ...env,
      FIXTURE_ISOLATE: '0',
    })
})

// the failures in the report
const failures = (output) =>
  output.slice(output.indexOf('Failed Tests'), output.indexOf('[2/2]'))
test('error stacks and code frames in the report', async () => {
  const classic = await run('C', ['fail'])
  assert.equal(classic.code, 1)
  assert.match(classic.output, /❯ thrower src\/thrower\.ts:9:\d+/)
  for (const [name, env] of Object.entries(VARIANTS)) {
    const { code, output } = await run('N', ['fail'], env)
    assert.equal(code, 1)
    assert.equal(failures(output), failures(classic.output), name)
  }
})

test('inline snapshots are written at the right place', async () => {
  const file = path.join(root, 'src/inline.test.ts')
  await pass('C', ['inline', '--update'])
  const classic = fs.readFileSync(file, 'utf8')
  assert.match(classic, /toMatchInlineSnapshot\(`\n/)
  for (const [name, env] of Object.entries(VARIANTS)) {
    setup()
    await pass('N', ['inline', '--update'], env)
    assert.equal(fs.readFileSync(file, 'utf8'), classic, name)
  }
  setup()
})

test('payload files are gone during and after a run', async () => {
  await pass('N', ['dir'], { EXPECT_DIR: '1' })
  await pass('N', ['dir'], { RMR_PAYLOAD_FILES: '0' })
  assert.deepEqual(payloadDirs(), [])
})

test('a worker that dies', async () => {
  const { code, output } = await run('N', ['crash', 'stack.test'])
  assert.equal(code, 1)
  assert.match(output, /Worker exited unexpectedly|SIGKILL/)
  assert.match(output, /Tests +4 passed \(5\)/)
  assert.deepEqual(payloadDirs(), [])
})

test('a main process that is killed: the next run cleans up, and leaves live processes alone', async () => {
  const ready = path.join(root, 'ready')
  const { child, done } = start('N', ['wait'], { READY: ready })
  while (!fs.existsSync(ready)) await sleep(50)
  const [dir] = payloadDirs()
  assert.ok(dir)
  fs.writeFileSync(path.join(tmp, dir, '99'), 'left')
  // while it lives, another run leaves its directory alone
  await pass('N', ['stack.test'])
  assert.deepEqual(payloadDirs(), [dir])
  child.kill('SIGKILL')
  await done
  assert.deepEqual(payloadDirs(), [dir])
  // of another machine or container with the same temporary directory
  const other = `${PREFIX}0123456789-1-abc`
  fs.mkdirSync(path.join(tmp, other))
  await pass('N', ['stack.test'])
  assert.deepEqual(payloadDirs(), [other])
  fs.rmdirSync(path.join(tmp, other))
})

test('a worker that cannot read the files gets the payload in the answer', async () => {
  const hook = path.join(root, 'blind.cjs')
  fs.writeFileSync(
    hook,
    `const fs = require('node:fs'), { openSync } = fs
if (process.send) fs.openSync = (file, ...args) => {
  if (String(file).includes('${PREFIX}')) { fs.appendFileSync(${JSON.stringify(path.join(root, 'blind.log'))}, file + '\\n'); throw new Error('ENOENT') }
  return openSync(file, ...args)
}`,
  )
  await pass('N', ['stack.test', 'mock.test'], {
    NODE_OPTIONS: `--require ${hook}`,
  })
  // once per worker: after that the server does not try again
  const tried = fs
    .readFileSync(path.join(root, 'blind.log'), 'utf8')
    .trim()
    .split('\n')
  assert.equal(tried.length, 2)
  assert.deepEqual(payloadDirs(), [])
})
test('a main process that cannot write the files', async () => {
  const hook = path.join(root, 'full.cjs')
  fs.writeFileSync(
    hook,
    `const fs = require('node:fs'), { writeFileSync } = fs
if (!process.send) fs.writeFileSync = (file, ...args) => {
  if (typeof file === 'number') { writeFileSync(file, 'half'); throw new Error('ENOSPC') }
  return writeFileSync(file, ...args)
}`,
  )
  await pass('N', ['stack.test', 'mock.test', 'dir'], {
    NODE_OPTIONS: `--require ${hook}`,
    EXPECT_DIR: '1',
  })
  assert.deepEqual(payloadDirs(), [])
})

test('a worker that dies before it opens the file: gone while the main process lives', async () => {
  const hook = path.join(root, 'die.cjs')
  fs.writeFileSync(
    hook,
    `const fs = require('node:fs'), { openSync } = fs
if (process.send) fs.openSync = (file, ...args) => {
  if (String(file).includes('${PREFIX}')) process.kill(process.pid, 'SIGKILL')
  return openSync(file, ...args)
}`,
  )
  const script = path.join(root, 'die.mjs')
  fs.writeFileSync(
    script,
    `import fs from 'node:fs'
import { startVitest } from 'vitest/node'
const vitest = await startVitest('test', ['stack.test'], { watch: true, reporters: [{}] })
const dirs = fs.readdirSync(process.env.TMPDIR).filter((n) => n.startsWith('${PREFIX}'))
console.log('RESULT' + JSON.stringify([vitest.state.getUnhandledErrors().length, dirs.map((d) => fs.readdirSync(process.env.TMPDIR + '/' + d))]))
await vitest.close()
process.exit()`,
  )
  const { output } = await start(
    'N',
    [],
    { NODE_OPTIONS: `--require ${hook}` },
    script,
  ).done
  assert.deepEqual(
    JSON.parse(output.match(/RESULT(.*)/)?.[1] ?? 'null'),
    [1, [[]]],
    output,
  )
})

test('a project path with `%20`', async () => {
  const dir = path.join(root, 'a%20b')
  fs.mkdirSync(dir)
  for (const name of [
    'package.json',
    'vitest.config.mjs',
    'src',
    'node_modules',
  ])
    fs.cpSync(path.join(root, name), path.join(dir, name), {
      recursive: true,
      verbatimSymlinks: true,
    })
  for (const [name, env] of Object.entries(VARIANTS)) {
    const { code, output } = await start(
      'N',
      ['stack.test'],
      env,
      undefined,
      dir,
    ).done
    assert.equal(code, 0, name + output)
  }
})

test('watch mode: reruns map to the edited source and leave no files', async () => {
  const script = path.join(root, 'watch.mjs')
  fs.writeFileSync(
    script,
    `import fs from 'node:fs'
import { startVitest } from 'vitest/node'
const dirs = () => fs.readdirSync(process.env.TMPDIR).filter((n) => n.startsWith('${PREFIX}')).map((d) => fs.readdirSync(process.env.TMPDIR + '/' + d))
const vitest = await startVitest('test', ['stack.test'], { watch: true, reporters: [{}] })
const state = () => vitest.state.getTestModules().map((m) => m.ok())
const result = [[state(), dirs()]]
for (let i = 0; i < 3; i++) {
  const file = 'src/thrower.ts'
  fs.writeFileSync(file, '// moved\\n'.repeat(i + 1) + fs.readFileSync(file, 'utf8'))
  const spec = await vitest.globTestSpecifications(['stack.test'])
  vitest.invalidateFile(process.cwd() + '/' + file)
  await vitest.rerunTestSpecifications(spec)
  result.push([state(), dirs()])
}
await vitest.close()
console.log('RESULT' + JSON.stringify(result))
process.exit()`,
  )
  const child = spawn(process.execPath, [script], {
    cwd: root,
    env: {
      ...process.env,
      TMPDIR: tmp,
      CI: '',
      VITEST_ROLLDOWN_MODULE_RUNNER: '1',
      ROLLDOWN_MODULE_RUNNER_PATH: path.join(
        RD,
        'dist/experimental-module-runner.mjs',
      ),
    },
  })
  let output = ''
  child.stdout.on('data', (d) => (output += d))
  child.stderr.on('data', (d) => (output += d))
  await new Promise((resolve) => child.on('close', resolve))
  const result = JSON.parse(output.match(/RESULT(.*)/)?.[1] ?? 'null')
  assert.deepEqual(result, Array(4).fill([[true], [[]]]), output)
  assert.deepEqual(payloadDirs(), [])
  setup()
})

// The harness does not map the coverage of payloads: a module that ran is missing from the report.
test('coverage with v8 is the same as without payload files and line maps', async () => {
  const report = async (env) => {
    const dir = path.join(root, 'coverage')
    fs.rmSync(dir, { recursive: true, force: true })
    const { output } = await run(
      'N',
      [
        'stack.test',
        '--coverage.enabled',
        '--coverage.provider=v8',
        '--coverage.include=src/**/*.ts',
        '--coverage.reporter=json',
      ],
      env,
    )
    try {
      return fs.readFileSync(path.join(dir, 'coverage-final.json'), 'utf8')
    } catch {
      return output
    }
  }
  assert.equal(await report({}), await report(VARIANTS.neither))
})
