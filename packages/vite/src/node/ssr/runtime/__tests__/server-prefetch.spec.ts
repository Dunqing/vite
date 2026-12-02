import { beforeEach, describe, expect, onTestFinished, vi } from 'vitest'
import type { ModuleRunner } from '../../../../module-runner'
import type { Plugin } from '../../../plugin'
import type { RunnableDevEnvironment } from '../../../server/environments/runnableEnvironment'
import { createServerModuleRunner } from '../serverModuleRunner'
import { runnerTest as it } from './utils'

declare global {
  var __prefetchEvents: string[]
}

const events: string[] = []
const files: Record<string, string> = {}
const loadHooks: Record<string, () => Promise<void> | void> = {}

// a module that imports `deps` in order, then records its evaluation
function mod(name: string, deps: string[] = [], body = '') {
  files[name] =
    deps.map((dep) => `import 'prefetch:${dep}'\n`).join('') +
    `${body}\n__prefetchEvents.push('eval ${name}')\n`
}

const url = (name: string) => `/@id/__x00__prefetch:${name}`

// each of `names` finishes loading only once all of them have started
function loadTogether(names: string[]) {
  const { promise: allStarted, resolve } = Promise.withResolvers<void>()
  let started = 0
  for (const name of names) {
    loadHooks[name] = () => {
      if (++started === names.length) resolve()
      return Promise.race([
        allStarted,
        new Promise<void>((_, reject) =>
          setTimeout(() => reject(new Error('not fetched in parallel')), 2000),
        ),
      ])
    }
  }
}

const fixturesPlugin: Plugin = {
  name: 'prefetch-fixtures',
  resolveId(id) {
    if (id.startsWith('prefetch:')) return `\0${id}`
  },
  async load(id) {
    if (!id.startsWith('\0prefetch:')) return
    const name = id.slice('\0prefetch:'.length)
    events.push(`load ${name}`)
    await loadHooks[name]?.()
    return files[name]
  },
}

describe('module runner prefetch', () => {
  it.override('runnerOptions', { hmr: false })
  it.override('config', { plugins: [fixturesPlugin] })
  beforeEach(() => {
    globalThis.__prefetchEvents = events
    events.length = 0
    for (const key in files) delete files[key]
    for (const key in loadHooks) delete loadHooks[key]
  })

  // A runner for a server that sends no `staticImports`: it fetches each
  // import when evaluation reaches it, as without prefetching.
  function createSequentialRunner(
    environment: RunnableDevEnvironment,
  ): ModuleRunner {
    const fetchModule = vi
      .spyOn(environment, 'fetchModule')
      .mockImplementation(async (...args) => {
        const result = await Object.getPrototypeOf(
          environment,
        ).fetchModule.apply(environment, args)
        delete result.staticImports
        return result
      })
    const runner = createServerModuleRunner(environment, { hmr: false })
    onTestFinished(() => {
      fetchModule.mockRestore()
      return runner.close()
    })
    return runner
  }

  it('fetches static imports in parallel without HMR', async ({ runner }) => {
    expect(runner.hmrClient).toBeUndefined()
    mod(
      'root',
      ['a', 'b', 'c'],
      `export const load = () => import('prefetch:dyn')`,
    )
    mod('dyn')
    for (const name of ['a', 'b', 'c']) mod(name)
    loadTogether(['a', 'b', 'c'])
    await runner.import(url('root'))
    // the parallel loads start in any order, all before evaluation
    expect(events.slice(0, 4).sort()).toStrictEqual([
      'load a',
      'load b',
      'load c',
      'load root',
    ])
    expect(events.slice(4)).toStrictEqual([
      'eval a',
      'eval b',
      'eval c',
      'eval root',
    ])
  })

  it('evaluates modules in the same order as without prefetch', async ({
    runner,
    environment,
  }) => {
    mod('root', ['a', 'b'])
    mod('a', ['c', 'shared'])
    mod('b', ['shared', 'd'])
    mod('c', ['d'])
    mod('d')
    mod('shared')
    const order = ['d', 'c', 'shared', 'a', 'b', 'root'].map((n) => `eval ${n}`)

    const fetchModule = vi.spyOn(environment, 'fetchModule')
    await runner.import(url('root'))
    expect(events.filter((e) => e.startsWith('eval'))).toStrictEqual(order)
    const prefetchedFetches = fetchModule.mock.calls.length

    events.length = 0
    fetchModule.mockClear()
    environment.moduleGraph.invalidateAll()
    await createSequentialRunner(environment).import(url('root'))
    expect(events.filter((e) => e.startsWith('eval'))).toStrictEqual(order)
    // one per import, and a fetched module that is imported again
    // is confirmed with `{ cache: true }`
    expect(fetchModule).toHaveBeenCalledTimes(8)
    expect(prefetchedFetches).toBeLessThanOrEqual(8)
  })

  it('throws an error of a prefetched module at its import', async ({
    runner,
    environment,
  }) => {
    mod('root', ['ok', 'bad', 'after'])
    mod('ok')
    mod('bad')
    mod('after')
    loadHooks.bad = () => {
      throw new Error('cannot load bad')
    }

    const error = await runner.import(url('root')).catch((e) => e)
    expect(error).toBeInstanceOf(Error)
    expect(error.message).toContain('cannot load bad')
    expect(events.filter((e) => e.startsWith('eval'))).toStrictEqual([
      'eval ok',
    ])

    events.length = 0
    const expected = await createSequentialRunner(environment)
      .import(url('root'))
      .catch((e) => e)
    expect(error.message).toBe(expected.message)
  })

  it('drops what is still queued for an import when it settles', async ({
    runner,
  }) => {
    // 16 fetches ahead stay in flight, so `q16` onwards wait in the queue
    const names = Array.from({ length: 20 }, (_, i) => `q${i}`)
    mod('root', ['bad', ...names])
    mod('bad')
    loadHooks.bad = () => {
      throw new Error('cannot load bad')
    }
    const { promise: gate, resolve } = Promise.withResolvers<void>()
    for (const name of names) {
      mod(name)
      loadHooks[name] = () => gate
    }
    try {
      await expect(runner.import(url('root'))).rejects.toThrow(
        'cannot load bad',
      )
      expect((runner as any).prefetchQueue).toStrictEqual([])
    } finally {
      resolve()
    }
  })

  it('handles circular imports', async ({ runner, environment }) => {
    mod('root', [], `export { value } from 'prefetch:a'`)
    mod('a', [], `import { b } from 'prefetch:b'\nexport const value = 'a' + b`)
    mod('b', ['a'], `export const b = 'b'`)

    const mod1 = await runner.import(url('root'))
    const mod2 = await createSequentialRunner(environment).import(url('root'))
    expect(mod1.value).toBe('ab')
    expect(mod2.value).toBe('ab')
    expect(events.filter((e) => e.startsWith('eval'))).toStrictEqual([
      'eval b',
      'eval a',
      'eval root',
      'eval b',
      'eval a',
      'eval root',
    ])
  })

  it('fetches each import when evaluation reaches it if the server sends no staticImports', async ({
    environment,
  }) => {
    mod('root', ['a', 'b', 'c'])
    mod('a')
    mod('b')
    mod('c')

    await createSequentialRunner(environment).import(url('root'))
    expect(events).toStrictEqual([
      'load root',
      'load a',
      'eval a',
      'load b',
      'eval b',
      'load c',
      'eval c',
      'eval root',
    ])
  })

  it('does not use a prefetched module in a later import', async ({
    runner,
    environment,
  }) => {
    // `m` and its import `d` are fetched ahead, but `fails` stops the
    // evaluation before it reaches `m`
    mod('root', ['fails', 'm'])
    mod('fails', [], `throw new Error('fails')`)
    mod('m', [], `export { value } from 'prefetch:d'`)
    files.d = `export const value = 1`
    const { promise: dLoaded, resolve } = Promise.withResolvers<void>()
    loadHooks.d = resolve
    loadHooks.fails = () => dLoaded

    await expect(runner.import(url('root'))).rejects.toThrow('fails')
    await vi.waitFor(() => {
      expect(
        runner.evaluatedModules.getModuleByUrl(url('d'))?.meta,
      ).toBeDefined()
    })

    files.d = `export const value = 2`
    environment.moduleGraph.invalidateModule(
      environment.moduleGraph.getModuleById('\0prefetch:d')!,
    )
    // the server still has `m`, as when `m` accepts updates of `d`, so the
    // runner's check of `m` is answered with `{ cache: true }`
    await environment.transformRequest('\0prefetch:m')
    mod('entry', [], `export { value } from 'prefetch:m'`)
    const entry = await runner.import(url('entry'))
    expect(entry.value).toBe(2)
  })

  it('does not keep the prefetched modules of a failed import while another import is in progress', async ({
    runner,
    environment,
  }) => {
    // `slow` keeps an import in progress until the end of the test
    const { promise: slowGate, resolve: releaseSlow } =
      Promise.withResolvers<void>()
    mod('slow')
    loadHooks.slow = () => slowGate
    const slowImport = runner.import(url('slow'))
    try {
      await vi.waitFor(() => expect(events).toContain('load slow'))

      mod('root', ['fails', 'm'])
      mod('fails', [], `throw new Error('fails')`)
      mod('m', [], `export { value } from 'prefetch:d'`)
      files.d = `export const value = 1`
      const { promise: dLoaded, resolve } = Promise.withResolvers<void>()
      loadHooks.d = resolve
      loadHooks.fails = () => dLoaded

      await expect(runner.import(url('root'))).rejects.toThrow('fails')
      await vi.waitFor(() => {
        expect(
          runner.evaluatedModules.getModuleByUrl(url('d'))?.meta,
        ).toBeDefined()
      })

      files.d = `export const value = 2`
      environment.moduleGraph.invalidateModule(
        environment.moduleGraph.getModuleById('\0prefetch:d')!,
      )
      await environment.transformRequest('\0prefetch:m')
      mod('entry', [], `export { value } from 'prefetch:m'`)
      const entry = await runner.import(url('entry'))
      expect(entry.value).toBe(2)
    } finally {
      releaseSlow()
      await slowImport
    }
  })

  it('fetches the imports of a dynamic import ahead after its importer has loaded', async ({
    runner,
  }) => {
    mod('root', [], `export const load = () => import('prefetch:lazy')`)
    mod('lazy', ['a', 'b', 'c'], `export const value = 'lazy'`)
    for (const name of ['a', 'b', 'c']) mod(name)
    const root = await runner.import(url('root'))

    loadTogether(['a', 'b', 'c'])
    expect((await root.load()).value).toBe('lazy')
    expect(events.filter((e) => e.startsWith('eval'))).toStrictEqual([
      'eval root',
      'eval a',
      'eval b',
      'eval c',
      'eval lazy',
    ])
  })

  it('still loads imports when an override passes a new callstack', async ({
    runner,
  }) => {
    const directRequest = (runner as any).directRequest.bind(runner)
    ;(runner as any).directRequest = (u: string, m: any, cs: string[]) =>
      directRequest(u, m, [...cs])
    mod('root', ['a', 'b'])
    mod('a', ['c'])
    mod('b')
    mod('c')

    await runner.import(url('root'))
    // imports under the new callstack still load and evaluate in order
    expect(events.filter((e) => e.startsWith('load')).sort()).toStrictEqual([
      'load a',
      'load b',
      'load c',
      'load root',
    ])
    expect(events.filter((e) => e.startsWith('eval'))).toStrictEqual([
      'eval c',
      'eval a',
      'eval b',
      'eval root',
    ])
  })
})
