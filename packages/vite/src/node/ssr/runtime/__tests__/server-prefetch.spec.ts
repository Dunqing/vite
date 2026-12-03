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
const evals = () => events.filter((e) => e.startsWith('eval'))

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
    // the dynamic import is not fetched ahead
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
    expect(evals()).toStrictEqual(order)
    const prefetchedFetches = fetchModule.mock.calls.length

    events.length = 0
    fetchModule.mockClear()
    environment.moduleGraph.invalidateAll()
    await createSequentialRunner(environment).import(url('root'))
    expect(evals()).toStrictEqual(order)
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
    expect(evals()).toStrictEqual(['eval ok'])

    events.length = 0
    const expected = await createSequentialRunner(environment)
      .import(url('root'))
      .catch((e) => e)
    expect(error.message).toBe(expected.message)
  })

  it('handles circular imports', async ({ runner, environment }) => {
    mod('root', [], `export { value } from 'prefetch:a'`)
    mod('a', [], `import { b } from 'prefetch:b'\nexport const value = 'a' + b`)
    mod('b', ['a'], `export const b = 'b'`)

    const mod1 = await runner.import(url('root'))
    const mod2 = await createSequentialRunner(environment).import(url('root'))
    expect(mod1.value).toBe('ab')
    expect(mod2.value).toBe('ab')
    expect(evals()).toStrictEqual([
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

  // Like a layout and a page imported at once: the page's import fetches
  // `shared`, and the layout's import evaluates it first.
  it('does not fetch more than without prefetch when another import evaluates a module', async ({
    environment,
  }) => {
    const reached = (event: string) =>
      vi.waitFor(() => expect(events).toContain(event), { interval: 5 })
    mod('layout', ['shared'])
    mod('page', ['p', 'shared'])
    mod('shared', ['a', 'b', 'c'])
    mod('p')
    for (const name of ['a', 'b', 'c']) mod(name, ['leaf'])
    mod('leaf')
    const countFetches = async (runner: ModuleRunner) => {
      const fetchModule = vi.spyOn(environment, 'fetchModule')
      fetchModule.mockClear()
      await Promise.all([
        runner.import(url('page')),
        runner.import(url('layout')),
      ])
      return fetchModule.mock.calls.length
    }

    loadHooks.layout = () => reached('load shared')
    loadHooks.p = () => reached('eval shared')
    const runner = createServerModuleRunner(environment, { hmr: false })
    onTestFinished(() => runner.close())
    const prefetched = await countFetches(runner)
    expect(evals()).toStrictEqual([
      'eval leaf',
      'eval a',
      'eval b',
      'eval c',
      'eval shared',
      'eval layout',
      'eval p',
      'eval page',
    ])
    vi.restoreAllMocks()
    // the server keeps the transforms, so the hooks don't run again
    expect(prefetched).toBeLessThanOrEqual(
      await countFetches(createSequentialRunner(environment)),
    )
  })

  // `m` and its import `d` are fetched ahead, but `fails` stops the import
  // before it reaches `m`. Then `d` changes while the server keeps `m`, as
  // when `m` accepts updates of `d`, so the runner's check of `m` is answered
  // with `{ cache: true }`. A later import must still get the new `d`, also
  // while another import is in progress.
  for (const overlapping of [false, true]) {
    it(`does not use a module fetched ahead by a failed import later${overlapping ? ' while another import is in progress' : ''}`, async ({
      runner,
      environment,
    }) => {
      const { promise: slowGate, resolve: releaseSlow } =
        Promise.withResolvers<void>()
      mod('slow')
      loadHooks.slow = () => slowGate
      const slowImport = overlapping ? runner.import(url('slow')) : undefined
      try {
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
        expect((await runner.import(url('entry'))).value).toBe(2)
      } finally {
        releaseSlow()
        await slowImport
      }
    })
  }

  // `first` waits on `slow`, while `m` and its import `d` are fetched ahead
  // for it. Then `d` changes while the server keeps `m`, as when `m` accepts
  // updates of `d`. An import that starts after the change and evaluates `m`
  // first must get the new `d`, though `first` is still in progress.
  it('does not use modules another import fetched ahead before it started', async ({
    runner,
    environment,
  }) => {
    const { promise: slowGate, resolve: releaseSlow } =
      Promise.withResolvers<void>()
    mod('slow')
    loadHooks.slow = () => slowGate
    mod('first', ['slow', 'm'])
    mod('m', [], `export { value } from 'prefetch:d'`)
    files.d = `export const value = 1`
    const first = runner.import(url('first'))
    try {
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
      mod('second', [], `export { value } from 'prefetch:m'`)
      expect((await runner.import(url('second'))).value).toBe(2)
    } finally {
      releaseSlow()
      await first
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
    expect(evals()).toStrictEqual([
      'eval root',
      'eval a',
      'eval b',
      'eval c',
      'eval lazy',
    ])
  })

  it('fetches at most 64 imports ahead at once', async ({ runner }) => {
    const names = Array.from({ length: 200 }, (_, i) => `m${i}`)
    mod('root', names)
    let loading = 0
    let maxLoading = 0
    for (const name of names) {
      mod(name)
      loadHooks[name] = async () => {
        maxLoading = Math.max(maxLoading, ++loading)
        await new Promise((r) => setTimeout(r, 5))
        loading--
      }
    }
    await runner.import(url('root'))
    // more than one at a time, but never all 200
    expect(maxLoading).toBeGreaterThan(1)
    expect(maxLoading).toBeLessThanOrEqual(64)
    expect(evals()).toStrictEqual([
      ...names.map((name) => `eval ${name}`),
      'eval root',
    ])
  })

  // `shared` waits for a slot in `root`'s imports, while `first` imports and
  // evaluates it. Fetching it again could replace a result that is about to be
  // evaluated: a Vitest mock and its original share one module.
  it('does not fetch ahead a module that was fetched while it waited for a slot', async ({
    runner,
    environment,
  }) => {
    const { promise: gate, resolve: release } = Promise.withResolvers<void>()
    const { promise: slotGate, resolve: freeSlot } =
      Promise.withResolvers<void>()
    const slow = Array.from({ length: 64 }, (_, i) => `slow${i}`)
    mod('root', ['first', ...slow, 'shared', 'last'])
    mod('first', ['shared'])
    mod('shared')
    mod('last')
    for (const name of slow) {
      mod(name)
      loadHooks[name] = () => gate
    }
    loadHooks.slow0 = () => slotGate
    const fetchModule = vi.spyOn(environment, 'fetchModule')
    const root = runner.import(url('root'))
    try {
      await vi.waitFor(() => {
        expect(events).toContain('eval first')
        // it took the slot of `first`, so all 64 are in use again
        expect(events).toContain('load slow63')
      })
      expect(events).not.toContain('load last')
      freeSlot()
      // `last` is behind `shared` in the queue
      await vi.waitFor(() => expect(events).toContain('load last'))
      expect(
        fetchModule.mock.calls.filter(([u]) => u === url('shared')),
      ).toHaveLength(1)
    } finally {
      freeSlot()
      release()
      await root
    }
    expect(evals()).toStrictEqual([
      'eval shared',
      'eval first',
      ...slow.map((name) => `eval ${name}`),
      'eval last',
      'eval root',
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
    // imports under the new callstack still load and run in order
    expect(events.filter((e) => e.startsWith('load')).sort()).toStrictEqual([
      'load a',
      'load b',
      'load c',
      'load root',
    ])
    expect(evals()).toStrictEqual(['eval c', 'eval a', 'eval b', 'eval root'])
  })

  describe('with dev.preTransformRequests', () => {
    it.override('config', {
      plugins: [fixturesPlugin],
      environments: { ssr: { dev: { preTransformRequests: true } } },
    })

    it('does not pre-transform imports the runner fetches ahead', async ({
      runner,
      environment,
    }) => {
      const warmupRequest = vi.spyOn(environment, 'warmupRequest')
      mod('root', ['a', 'b'])
      mod('a')
      mod('b')

      await runner.import(url('root'))
      expect(warmupRequest).not.toHaveBeenCalled()
      expect(evals()).toStrictEqual(['eval a', 'eval b', 'eval root'])
    })

    it('pre-transforms imports for a fetch without prefetch', async ({
      environment,
    }) => {
      const warmupRequest = vi.spyOn(environment, 'warmupRequest')
      mod('root', ['a', 'b'])
      mod('a')
      mod('b')

      await environment.fetchModule(url('root'))
      expect(warmupRequest.mock.calls.map(([u]) => u).sort()).toStrictEqual([
        '\0prefetch:a',
        '\0prefetch:b',
      ])
    })
  })
})
