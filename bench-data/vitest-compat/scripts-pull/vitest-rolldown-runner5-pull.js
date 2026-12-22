// Inserted into Vitest's test runner chunk by patch-vitest5-rolldown-module-runner-pull.mjs (pull protocol). /*rmr4*/
// Test files are imported through Rolldown's ModuleRunner, one per test file. Mocks come from
// Vitest's own mocker: before a graph runs, `beforeRun` resolves the queued mocks and builds the
// exports of every mocked module that is about to run, and `initModule` serves them.
async function rolldownImportFile(testRunner, filepath, source) {
  // setup files run in the runner of the test file they set up, so they share its module instances
  const testFile =
    source === 'setup'
      ? (testRunner._currentSpecification?.filepath ??
        testRunner.workerState.filepath)
      : filepath
  const current = globalThis.__vitestRolldownRunner
  if (current?.testFile === testFile)
    return rolldownProfiled(current, filepath, source)
  const { ModuleRunner } = await import(process.env.ROLLDOWN_MODULE_RUNNER_PATH)
  const { createNodeImportMeta } = await import('vite/module-runner')
  const nodePath = await import('node:path')
  const fs = await import('node:fs')
  const { builtinModules, SourceMap } = await import('node:module')
  const builtins = new Set(builtinModules)
  const { fileURLToPath } = await import('node:url')
  const state = testRunner.workerState
  const environment = testRunner.viteEnvironment
  const mocker = testRunner.moduleRunner.mocker
  const root = process.cwd()
  class VitestRolldownRunner extends ModuleRunner {
    mocked = new Map()
    // an external, loaded or failed to load (a module that does not exist, which a test may mock),
    // by registry key: one per copy a specifier resolves to (`externalKey`)
    isExternal(id) {
      return this.externals.has(id) || this.externalErrors.has(id)
    }
    // the id Vitest's mocker knows a module by: the resolved file of a bundled module, the id of an external
    fileOf(id) {
      if (this.isExternal(id)) {
        // Vitest's mocker drops the `node:` prefix of builtins
        if (id.startsWith('node:')) return id.slice(5)
        // a bare specifier the external rule keeps unresolved (`@vitest/*`): the mocker knows
        // the file it resolves to from the importer that loaded this copy (`resolveExternals`)
        return (
          this.resolvedExternals.get(id) ??
          this.externalSources.get(id)?.id ??
          id
        )
      }
      let file = this.files.get(id)
      if (file === undefined) {
        file = nodePath.resolve(root, id)
        // A plugin's virtual module (`virtual-module`, not `\0`) has a stable id that reads as a
        // root-relative path. The mocker knows it by the id the plugin resolved, which is the
        // stable id itself: no file there means a virtual module. Only a file that exists is
        // cached (a module may be written later; a bare external may not be loaded yet).
        const query = file.indexOf('?')
        if (
          id.startsWith('\0') ||
          id.startsWith('\\0') ||
          fs.existsSync(query === -1 ? file : file.slice(0, query))
        )
          this.files.set(id, file)
        else file = id
      }
      return file
    }
    files = new Map()
    // registry keys of bare externals → the files Vitest's resolver gives them
    resolvedExternals = new Map()
    async resolveExternals(keys) {
      for (const key of keys) {
        const source = this.externalSources.get(key)
        const id = source?.id ?? key
        if (
          this.resolvedExternals.has(key) ||
          !this.isExternal(key) ||
          nodePath.isAbsolute(id) ||
          id.startsWith('node:') ||
          builtins.has(id)
        )
          continue
        // the id the mocker registers mocks of this copy by, whatever its shape, resolved from
        // the importer that loaded it (the test file for a load without one); a failed
        // resolution is tried again by the next `beforeRun`
        const importer =
          source?.importer === undefined
            ? this.testFile
            : this.fileOf(source.importer)
        try {
          this.resolvedExternals.set(
            key,
            (await mocker.resolveId(id, importer)).id,
          )
        } catch {}
      }
    }
    idOf(file) {
      if (this.isExternal(file)) return file
      // externals: node_modules files by path, builtins as `node:<name>`
      if (builtins.has(file) && !file.startsWith('node:')) return `node:${file}`
      return !nodePath.isAbsolute(file) || file.includes('/node_modules/')
        ? file
        : this.toStableId(file)
    }
    async beforeRun(ids) {
      if (!mocker) return
      await mocker.resolveMocks()
      // The modules about to run and the externals their payloads load (`loadExternal`) need their
      // mocks now. Other known externals may be reached by these modules too (Rolldown's graph lists
      // no external edges), so their mocks are prepared as well, but a factory that throws there is
      // left for the import that needs the module (`importExternal` → `beforeRun([id])`), where
      // Vitest's mocker would run it: code that catches a failing `import()` then sees the error.
      const needed = new Set([...ids, ...this.loadedExternals])
      this.loadedExternals.clear()
      const candidates = new Set([
        ...needed,
        ...this.externals.keys(),
        ...this.externalErrors.keys(),
      ])
      await this.resolveExternals(candidates)
      // As Vitest's mocker, which checks mocks on every request: a module that runs now gets the
      // current mock of a module it imports that ran already (a `vi.doMock` / `vi.doUnmock` since).
      // Modules that ran keep what they imported.
      await this.syncCachedImports(ids, candidates, needed)
      for (const id of candidates) {
        if (this.moduleCache.has(id) || this.creating.has(id)) continue
        const mock = mocker.getDependencyMock(this.fileOf(id))
        if (!mock) {
          this.mocked.delete(id)
          this.mockOf.delete(id)
        } else if (needed.has(id)) await this.prepareMock(id, mock)
        else
          try {
            await this.prepareMock(id, mock)
          } catch {
            this.mocked.delete(id)
          }
      }
    }
    // externals that payloads loaded since the last `beforeRun`
    loadedExternals = new Set()
    async loadExternal(id, importer) {
      const key = await super.loadExternal(id, importer)
      this.loadedExternals.add(key)
      return key
    }
    // ids whose mock is being created (its factory may import modules that reach it again)
    creating = new Set()
    async prepareMock(id, mock) {
      this.creating.add(id)
      this.mockOf.set(id, mock)
      try {
        this.mocked.set(id, await this.createMock(id, mock))
      } catch (error) {
        this.mockOf.delete(id)
        this.served.delete(id)
        // an automock registered before its actual module threw is not a mock to serve
        const partial = this.mocked.get(id)
        this.mocked.delete(id)
        if (
          partial &&
          this.moduleCache.get(id)?.exportsHolder.exports === partial
        )
          this.removeModuleCache(id)
        throw error
      } finally {
        this.creating.delete(id)
      }
    }
    async createMock(id, mock) {
      if (mock.type === 'manual')
        return this.callFunctionMock(this.fileOf(id), mock)
      if (mock.type === 'redirect') return this.import(mock.redirect)
      // An import cycle through the actual module reaches the mocked id again: it gets the mock's
      // exports object, filled once the actual module ran (Vitest's mocker hands out its partial
      // `mockedExports` the same way). Registered first, so the original never runs under the id.
      const exports = this.emptyModule()
      this.mocked.set(id, exports)
      return this.automock(await this.actual(id), mock.type, exports)
    }
    // As Vitest's mocker: the factory's result is cached under the mock path, which
    // `vi.doMock`/`vi.doUnmock` clear (`invalidateModuleById`; `vi.resetModules` keeps it)
    callFunctionMock(file, mock) {
      const mockId = mocker.getMockPath(file)
      return mocker.callFunctionMock(mockId, mockId, mock, [])
    }
    emptyModule() {
      const Object = mocker.primitives.Object
      const exports = Object.create(null)
      Object.defineProperty(exports, Symbol.toStringTag, {
        value: 'Module',
        configurable: true,
        writable: true,
      })
      return exports
    }
    automock(actual, type, exports = this.emptyModule()) {
      mocker.mockObject(actual, exports, type)
      return exports
    }
    // `vi.importActual`/`importMock` of a module this test file's graph has not loaded yet; resolves
    // to the module's registry id
    async ensureLoaded(id, file) {
      if (this.factories.has(id) || this.isExternal(id)) return id
      if (nodePath.isAbsolute(file) && !file.includes('/node_modules/')) {
        await this.import(file)
        return id
      }
      return this.loadExternal(id)
    }
    // the module itself, not its mock: its factory runs again under another id
    async actual(id) {
      if (this.externals.has(id)) return this.externals.get(id)
      if (this.externalErrors.has(id)) throw this.externalErrors.get(id)
      const actualId = `${id}?vitest_actual`
      if (!this.moduleCache.has(actualId) && this.factories.has(id)) {
        // The actual module's dependencies run under their own ids: create their mocks first, as
        // Vitest's mocker would when they are requested (a later mock in the same `beforeRun` batch
        // would otherwise find its module already run).
        if (mocker) {
          await mocker.resolveMocks()
          for (const dep of this.modulesToRun(id)) {
            if (dep === id || this.mocked.has(dep) || this.creating.has(dep))
              continue
            const mock = mocker.getDependencyMock(this.fileOf(dep))
            if (mock) await this.prepareMock(dep, mock)
          }
        }
      }
      // A CommonJS module registers its raw `module.exports`: give it an ESM shape, so its
      // automock has a `default`. As Vitest's `deps.interopDefault`: `exports.default` when the
      // module sets `__esModule` and has one, else `module.exports` (Node mode).
      const exports = this.actualExports(id)
      if (!this.moduleCache.get(actualId)?.isCommonJs) return exports
      const unwrap =
        state.config.deps?.interopDefault !== false &&
        Object(exports) === exports &&
        exports.__esModule &&
        'default' in exports
      return this.__toESM(exports, unwrap ? 0 : 1)
    }
    // the exports the actual module registered (raw `module.exports` for CommonJS), running it first
    actualExports(id) {
      if (this.externals.has(id)) return this.externals.get(id)
      if (this.externalErrors.has(id)) throw this.externalErrors.get(id)
      const actualId = `${id}?vitest_actual`
      if (!this.moduleCache.has(actualId)) {
        const factory = this.factories.get(id)
        if (!factory)
          throw new Error(
            `[vitest] ${id} is not in the module graph of this test file`,
          )
        // the module body's top-level `this`, as `initModule` calls the factory
        factory.call(
          this.globalThisAsTopLevelThis ? globalThis : undefined,
          actualId,
        )
      }
      return this.loadExports(actualId)
    }
    // An import of a module whose manual or redirect mock is being created (from its factory or
    // its `__mocks__` file) gets the actual module, which is not registered under the id: the mock
    // is, once created. Vitest's mocker tells such an import by the call stack; any import while
    // the mock is created stands in for that here (an unrelated import in the factory's async gap
    // gets the actual module too).
    isSelfImport(id) {
      return (
        this.creating.has(id) &&
        !this.mocked.has(id) &&
        !this.moduleCache.has(id)
      )
    }
    initModule(id) {
      if (this.isSelfImport(id)) return this.actualExports(id)
      if (this.mocked.has(id) && !this.moduleCache.has(id)) {
        this.registerModule(id, { exports: this.mocked.get(id) })
        this.served.set(id, this.mockOf.get(id))
        return this.loadExports(id)
      }
      return super.initModule(id)
    }
    // the mock (`MockedModule`) whose exports `mocked` holds, by id
    mockOf = new Map()
    // the mock whose exports are registered under an id; none: the module itself
    served = new Map()
    // modules that ran, set aside while a mock is registered under their id
    originals = new Map()
    // Whether the module under `id`, which ran, is not what Vitest's mocker gives now.
    isStale(id) {
      if (this.creating.has(id)) return false
      // set aside for a mock that threw: restored, or the mock tried again
      if (!this.moduleCache.has(id)) return this.originals.has(id)
      return mocker.getDependencyMock(this.fileOf(id)) !== this.served.get(id)
    }
    // Registers the current mock under `id`, or the module itself once no mock is registered for
    // it: the module that ran before the mock (`originals`), else a new run. A mock whose factory
    // throws leaves nothing registered, so the next import runs the factory again.
    async syncMock(id) {
      if (!mocker) return
      await mocker.resolveMocks()
      if (!this.isStale(id)) return
      const mock = mocker.getDependencyMock(this.fileOf(id))
      const module = this.moduleCache.get(id)
      // the module that ran, with its body's error (a pending top-level await is not kept)
      if (module && !this.served.has(id) && this.factories.has(id))
        this.originals.set(id, {
          module,
          failed: this.moduleErrors.has(id),
          error: this.moduleErrors.get(id),
        })
      this.moduleCache.delete(id)
      this.lazyRequests.delete(id)
      this.moduleErrors.delete(id)
      this.evaluating.delete(id)
      this.served.delete(id)
      this.mocked.delete(id)
      this.mockOf.delete(id)
      if (mock) {
        await this.prepareMock(id, mock)
        if (!this.moduleCache.has(id)) this.initModule(id)
      } else if (this.originals.has(id)) {
        const original = this.originals.get(id)
        this.originals.delete(id)
        this.moduleCache.set(id, original.module)
        if (original.failed) this.moduleErrors.set(id, original.error)
      } else this.removeModuleCache(id)
    }
    // the imports of `ids` (about to run) that ran already, and the externals (no graph edges)
    async syncCachedImports(ids, externals, needed) {
      const start = performance.now()
      let checked = 0
      const stale = new Set()
      for (const id of ids)
        for (const dep of this.staticImports.get(id)?.edges ?? []) {
          checked++
          if (this.isStale(dep)) stale.add(dep)
        }
      for (const id of externals) {
        checked++
        if (this.isStale(id)) stale.add(id)
      }
      const p = this.__prof
      if (p) {
        p.syncMs = (p.syncMs ?? 0) + performance.now() - start
        p.syncChecked = (p.syncChecked ?? 0) + checked
      }
      for (const id of stale)
        if (!this.isExternal(id) || needed.has(id)) await this.syncMock(id)
        else
          // as for the first mock of an external no module here needs (the candidates below)
          try {
            await this.syncMock(id)
          } catch {}
    }
    async importExternal(id, importer) {
      // the copy this importer gets (not recorded in `loadedExternals`: `beforeRun([key])` follows)
      const key = await super.loadExternal(id, importer)
      await this.syncMock(key)
      const exports = await super.importExternal(id, importer)
      // a failed load that `import()` tried again may have got a copy that another directory
      // loaded already, under that copy's key
      const loaded = this.externalKey(id, importer)
      if (loaded === key) return exports
      await this.syncMock(loaded)
      return this.loadExports(loaded)
    }
    // `importExternal` reads the exports after `initModule`
    loadExports(id) {
      if (this.isSelfImport(id)) return this.actualExports(id)
      return super.loadExports(id)
    }
    async requestLazy(id, isNodeMode) {
      if (!this.isSelfImport(id)) {
        await this.syncMock(id)
        return super.requestLazy(id, isNodeMode)
      }
      const exports = await super.requestLazy(id, isNodeMode)
      // not memoized: once the mock is created, an `import()` gets the mock
      this.lazyRequests.delete(id)
      return this.moduleCache.get(`${id}?vitest_actual`)?.isCommonJs
        ? this.__toESM(exports, isNodeMode)
        : exports
    }
    // The file of the module a stack frame in a payload points into, through the payload's source
    // map: Vitest takes the importer of `vi.mock` from an unmapped frame (`getImporter`).
    originalFile(frame) {
      if (!frame) return undefined
      const lineMap = this.lineMap(frame.file)
      if (lineMap) {
        // the last mapping of the frame's line at or before its column
        const segment = lineMap._decoded[frame.line - 1]?.findLast(
          (segment) => segment[0] <= frame.column - 1,
        )
        return this.sourceFile(
          lineMap.sources[segment?.[1]],
          lineMap.sourceRoot,
        )
      }
      const map = this.sourceMaps.get(frame.file)?.text
      if (!map) return undefined
      let cached = this.payloadMaps.get(frame.file)
      if (cached?.map !== map) {
        const json = JSON.parse(map)
        cached = {
          map,
          root: json.sourceRoot ?? '',
          consumer: new SourceMap(json),
        }
        // the maps of released payloads go (`onPayloadReleased` dropped them from `sourceMaps`)
        for (const file of this.payloadMaps.keys())
          if (!this.sourceMaps.has(file)) this.payloadMaps.delete(file)
        this.payloadMaps.set(frame.file, cached)
      }
      // a mapping on the frame's own line (`findOrigin` would take one from an earlier line)
      const entry = cached.consumer.findEntry(frame.line - 1, frame.column - 1)
      const source =
        entry?.generatedLine === frame.line - 1 && entry.originalSource
      return this.sourceFile(source, cached.root)
    }
    // the file of a source of a payload's map
    sourceFile(source, sourceRoot) {
      // a virtual module has no file to resolve a relative path from (Rolldown writes `\0` ids
      // relative to the output directory, `../../\0virtual:x`)
      if (!source || source.includes('\0')) return undefined
      if (source.startsWith('file://')) return fileURLToPath(source)
      const query = source.indexOf('?')
      return nodePath.resolve(
        this.outDir ?? root,
        sourceRoot ?? '',
        query === -1 ? source : source.slice(0, query),
      )
    }
    payloadMaps = new Map()
    // The map of a payload for Vite's stack trace interceptor (`VitestEvaluatedModules`), which looks up
    // `file` with percent-encoded white space decoded.
    lineMap(file) {
      if (!ROLLDOWN_LINE_MAPS) return undefined
      const map = this.sourceMaps.get(file)
      if (!map && file?.includes('/__rolldown_hmr_patch.js?')) {
        for (const [name, candidate] of this.sourceMaps)
          if (name.replace(/%(?:20|09|0[ad])/gi, decodeURIComponent) === file)
            return candidate.lines(name, nodePath.resolve)
      }
      return map?.lines(file, nodePath.resolve)
    }
    // the source maps of large payloads stay in their files until they are read
    sourceMaps = new RolldownPayloadMaps()
    getSourceMap(file) {
      const map = this.sourceMaps.get(file)?.text
      return map ? { url: file, map } : null
    }
    // From bench-data/vitest-rolldown-module-runner/scripts/vitest-rolldown-runner.js (bce55a19):
    // externals load through Vitest's evaluator, as with the classic runner: its CommonJS interop
    // (`deps.interopDefault`) unwraps `exports.__esModule` + `exports.default`. Vite's own runner
    // does no such interop, so Rolldown's runner does not either.
    importNative(id, importer) {
      const evaluator = testRunner.moduleRunner.evaluator
      if (!evaluator?.runExternalModule || !nodePath.isAbsolute(id))
        return super.importNative(id, importer)
      return evaluator.runExternalModule(id)
    }
    // As Vitest's evaluator: `import.meta.vitest` in the test file (in-source tests), and
    // `import.meta.resolve` with Node's ESM resolution (Vite's `createNodeImportMeta`).
    createImportMeta(id, base) {
      const meta = {
        ...super.createImportMeta(id, base),
        resolve: createNodeImportMeta(base.filename).resolve,
      }
      if (base.filename === this.testFile)
        Object.defineProperty(meta, 'vitest', {
          get: () => globalThis.__vitest_index__,
        })
      return meta
    }
    reset() {
      super.reset()
      // externals stay loaded, but are registered again on next use, so a `vi.doMock` after
      // `vi.resetModules()` reaches them (Vitest's mocker checks mocks on every request)
      for (const id of [...this.externals.keys()])
        if (this.moduleCache.has(id)) this.removeModuleCache(id)
      this.mocked.clear()
      this.mockOf.clear()
      this.served.clear()
      this.originals.clear()
      this.files.clear()
      for (const id of [...this.moduleCache.keys()])
        if (id.endsWith('?vitest_actual')) this.removeModuleCache(id)
    }
  }
  const timed = async (f) => {
    const start = performance.now()
    try {
      return await f()
    } finally {
      state.durations.fetch += performance.now() - start
    }
  }
  const runner = new VitestRolldownRunner({
    root,
    // as the classic runner: Vite's SSR transform reads an uninitialized export (an import cycle)
    // as `undefined`, and Vitest's evaluator gives ES modules `require`, `__filename`, `__dirname`
    uninitializedExportsAsUndefined: true,
    commonJsGlobalsInEsm: true,
    // RMR_TOP_LEVEL_THIS=0 turns it off (the module body's `this` is then undefined, as in ESM)
    globalThisAsTopLevelThis: process.env.RMR_TOP_LEVEL_THIS !== '0',
    // the payload source maps' `sources` are relative to the output directory
    outDir: await state.rpc.rolldownRunnerOutDir(environment),
    transport: {
      // counted in Vitest's fetch duration like the classic runner's fetches (vitest-12149 harness)
      renderPatch: (query) =>
        timed(async () =>
          openRolldownPayload(
            await state.rpc.rolldownRunnerPatch(environment, query),
            state.rpc.rolldownRunnerReadPayload,
          ),
        ),
      renderModuleRunnerEntry: (file, query) =>
        timed(async () =>
          openRolldownPayload(
            await state.rpc.rolldownRunnerEntry(environment, file, query),
            state.rpc.rolldownRunnerReadPayload,
          ),
        ),
      // `import(x)` with a specifier computed at runtime, resolved from its importer
      resolveDynamicImport: (specifier, importer) =>
        state.rpc.rolldownRunnerResolve(environment, specifier, importer),
    },
  })
  current?.sourceMaps.clear() // the files of the last test file of this worker
  globalThis.__vitestRolldownRunner = runner
  // Fallback for an importer that is still a payload file (a frame `originalFile` could not map, or a
  // payload without a source map):
  // resolve from the test file, where a hoisted `vi.mock` is.
  const mockerOptions = mocker?.options
  if (mockerOptions && !mockerOptions.__rolldownResolveId) {
    const resolveId = mockerOptions.resolveId
    mockerOptions.__rolldownResolveId = resolveId
    mockerOptions.resolveId = (rawId, importer) => {
      const current = globalThis.__vitestRolldownRunner
      if (
        current &&
        (current.sourceMaps.has(importer) ||
          /\/__rolldown_hmr_patch\.js(\?|$)/.test(importer))
      )
        importer = current.testFile
      return resolveId(rawId, importer)
    }
  }
  runner.testFile = testFile
  if (mocker) {
    mocker.importActual = async (rawId, importer) => {
      const { id: file } = await mocker.resolveId(rawId, importer)
      const id = await runner.ensureLoaded(runner.idOf(file), file)
      return runner.actual(id)
    }
    mocker.importMock = async (rawId, importer) => {
      const { id: file } = await mocker.resolveId(rawId, importer)
      const id = await runner.ensureLoaded(runner.idOf(file), file)
      await mocker.resolveMocks()
      const mock = mocker.getDependencyMock(file)
      if (mock?.type === 'manual') return runner.callFunctionMock(file, mock)
      if (mock?.type === 'redirect') return runner.import(mock.redirect)
      const redirect = mocker.findMockRedirect(file, false)
      if (redirect) return runner.import(redirect)
      return runner.automock(await runner.actual(id), mock?.type ?? 'automock')
    }
  }
  return rolldownProfiled(runner, filepath, source)
}

// Investigation only (vitest-12149/nuxt/INVESTIGATION.md): with RMR_PROFILE=<dir>, time the phases of
// each import through the runner and append one JSON line per import to <dir>/<pid>.jsonl.
async function rolldownProfiled(runner, filepath, source) {
  const dir = process.env.RMR_PROFILE
  if (!dir) return runner.import(filepath)
  const p = (runner.__prof ??= {
    fetchMs: 0,
    serverMs: 0,
    bytes: 0,
    payloads: 0,
    payloadMs: 0,
    externalMs: 0,
    externalLoads: 0,
    beforeRunMs: 0,
    beforeRuns: 0,
  })
  if (!runner.__profWrapped) {
    runner.__profWrapped = true
    const t = runner.transport
    for (const name of ['renderPatch', 'renderModuleRunnerEntry']) {
      const f = t[name]
      t[name] = async (...a) => {
        const s = performance.now(),
          out = await f(...a)
        p.fetchMs += performance.now() - s
        p.serverMs += out.prof?.compileMs ?? 0
        ;(p.serverList ??= []).push(out.prof?.compileMs ?? null)
        if (out.prof?.lock) (p.lockList ??= []).push(out.prof.lock)
        p.bytes += out.code?.length ?? 0
        p.payloads++
        return out
      }
    }
    const wrap = (name, ms, n) => {
      const orig = runner[name].bind(runner)
      runner[name] = async (...a) => {
        const s = performance.now()
        try {
          return await orig(...a)
        } finally {
          p[ms] += performance.now() - s
          if (n) p[n]++
        }
      }
    }
    wrap('evaluatePayload', 'payloadMs')
    wrap('beforeRun', 'beforeRunMs', 'beforeRuns')
    const importNative = runner.importNative.bind(runner)
    runner.importNative = async (...a) => {
      const s = performance.now()
      try {
        return await importNative(...a)
      } finally {
        p.externalMs += performance.now() - s
        p.externalLoads++
      }
    }
  }
  const s = performance.now()
  try {
    return await runner.import(filepath)
  } finally {
    const fs = await import('node:fs')
    fs.appendFileSync(
      `${dir}/${process.pid}.jsonl`,
      JSON.stringify({
        testFile: runner.testFile,
        file: filepath,
        source,
        importMs: performance.now() - s,
        ...p,
        bundled: runner.factories.size,
        externals: runner.externals.size + runner.externalErrors.size,
      }) + '\n',
    )
  }
}
