import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { beforeEach, describe, expect, onTestFinished, vi } from 'vitest'
import { runnerTest as it } from './utils'

declare global {
  var __reuseEvents: string[]
  var __reuseEdit: () => Promise<void>
}

const events: string[] = []
const files: Record<string, string> = {}

const url = (name: string) => `/@id/__x00__reuse:${name}`

describe('module runner reuse within one load', () => {
  it.override('runnerOptions', { hmr: false })
  it.override('config', {
    plugins: [
      {
        name: 'reuse-fixtures',
        resolveId(id) {
          if (id.startsWith('reuse:')) return `\0${id}`
        },
        load(id) {
          if (!id.startsWith('\0reuse:')) return
          const name = id.slice('\0reuse:'.length)
          events.push(`load ${name}`)
          return files[name]
        },
      },
    ],
  })
  beforeEach(() => {
    globalThis.__reuseEvents = events
    events.length = 0
    for (const key in files) delete files[key]
  })

  it('asks the server about a module once per load', async ({
    runner,
    environment,
  }) => {
    files.root = `import 'reuse:a'\nimport 'reuse:b'\nimport 'reuse:c'`
    files.a = `import 'reuse:shared'`
    files.b = `import 'reuse:shared'`
    files.c = `import 'reuse:shared'`
    files.shared = `export const v = 1`
    const fetchModule = vi.spyOn(environment, 'fetchModule')
    await runner.import(url('root'))
    const shared = fetchModule.mock.calls.filter(([u]) =>
      u.endsWith('reuse:shared'),
    )
    expect(shared).toHaveLength(1)

    // a load of an evaluated entry only checks the entry
    fetchModule.mockClear()
    await runner.import(url('root'))
    expect(fetchModule).toHaveBeenCalledTimes(1)
  })

  // risk (a): an edit during a load is not seen until the next load
  it('does not see a server-side invalidation until the next load', async ({
    runner,
    environment,
  }) => {
    files.root = `import 'reuse:a'\nimport { v } from 'reuse:b'\nexport { v }`
    // `a` evaluates `shared`, then edits it on the server before `b` runs
    files.a = `import 'reuse:shared'\nawait __reuseEdit()`
    files.b = `export { v } from 'reuse:shared'`
    files.shared = `export const v = 1`
    globalThis.__reuseEdit = async () => {
      files.shared = `export const v = 2`
      environment.moduleGraph.invalidateModule(
        environment.moduleGraph.getModuleById('\0reuse:shared')!,
      )
    }
    onTestFinished(() => {
      globalThis.__reuseEdit = async () => {}
    })

    const first = await runner.import(url('root'))
    // without reuse, `b`'s import asks the server, gets the new code and
    // re-evaluates `shared`: the value would be 2
    expect(first.v).toBe(1)

    globalThis.__reuseEdit = async () => {}
    files.next = `export { v } from 'reuse:shared'`
    const next = await runner.import(url('next'))
    expect(next.v).toBe(2)
  })

  it('does not share a load with an overlapping top-level import', async ({
    runner,
    environment,
  }) => {
    const gate = Promise.withResolvers<void>()
    const reached = Promise.withResolvers<void>()
    globalThis.__reuseEdit = async () => {
      reached.resolve()
      await gate.promise
    }
    onTestFinished(() => {
      globalThis.__reuseEdit = async () => {}
    })
    files.one = `import 'reuse:shared'\nawait __reuseEdit()`
    files.two = `import 'reuse:shared'`
    files.shared = ``
    const fetchModule = vi.spyOn(environment, 'fetchModule')
    const one = runner.import(url('one'))
    await reached.promise
    // `one` is still in progress and has `shared` in its table
    await runner.import(url('two'))
    gate.resolve()
    await one
    const shared = fetchModule.mock.calls.filter(([u]) =>
      u.endsWith('reuse:shared'),
    )
    // `two` confirmed `shared` itself
    expect(shared).toHaveLength(2)
  })

  // risk (c): bare specifiers resolve per importer
  it('asks the server for every bare specifier', async ({
    runner,
    environment,
  }) => {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'vite-reuse-bare-'))
    onTestFinished(() => fs.rmSync(dir, { recursive: true, force: true }))
    for (const [side, value] of [
      ['x', 'from x'],
      ['y', 'from y'],
    ]) {
      const pkg = path.join(dir, side, 'node_modules', 'reuse-bare-dep')
      fs.mkdirSync(pkg, { recursive: true })
      fs.writeFileSync(
        path.join(pkg, 'package.json'),
        JSON.stringify({
          name: 'reuse-bare-dep',
          type: 'module',
          exports: './index.js',
        }),
      )
      fs.writeFileSync(
        path.join(pkg, 'index.js'),
        `export const value = ${JSON.stringify(value)}`,
      )
      fs.writeFileSync(
        path.join(dir, side, 'entry.js'),
        `export { value } from 'reuse-bare-dep'`,
      )
    }
    const fsUrl = (side: string) =>
      `/@fs${path.join(dir, side, 'entry.js').replaceAll('\\', '/')}`
    files.root = [
      `import { value as x } from ${JSON.stringify(fsUrl('x'))}`,
      `import { value as y } from ${JSON.stringify(fsUrl('y'))}`,
      `export { x, y }`,
    ].join('\n')

    const fetchModule = vi.spyOn(environment, 'fetchModule')
    const mod = await runner.import(url('root'))
    expect(mod.x).toBe('from x')
    expect(mod.y).toBe('from y')
    expect(
      fetchModule.mock.calls.filter(([u]) => u === 'reuse-bare-dep'),
    ).toHaveLength(2)
  })
})
