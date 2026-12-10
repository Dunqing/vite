// Inserted into Vitest's test runner chunk by patch-vitest4-rolldown-module-runner-pull.mjs. /*rmr4*/
// Test files are imported through Rolldown's ModuleRunner, one per test file. Mocks come from
// Vitest's own mocker: before a graph runs, `beforeRun` resolves the queued mocks and builds the
// exports of every mocked module that is about to run, and `initModule` serves them.
async function rolldownImportFile(testRunner, filepath) {
  const { ModuleRunner } = await import(process.env.ROLLDOWN_MODULE_RUNNER_PATH)
  const nodePath = await import('node:path')
  const state = testRunner.workerState
  const environment = testRunner.viteEnvironment
  const mocker = testRunner.moduleRunner.mocker
  const root = process.cwd()
  class VitestRolldownRunner extends ModuleRunner {
    mocked = new Map()
    // an external, loaded or failed to load (a module that does not exist, which a test may mock)
    isExternal(id) {
      return this.externals.has(id) || this.externalErrors.has(id)
    }
    // the id Vitest's mocker knows a module by: the resolved file of a bundled module, the id of an external
    fileOf(id) {
      // Vitest's mocker drops the `node:` prefix of builtins
      if (this.isExternal(id)) return id.startsWith('node:') ? id.slice(5) : id
      return nodePath.resolve(root, id)
    }
    idOf(file) {
      return this.isExternal(file) || !nodePath.isAbsolute(file)
        ? file
        : this.toStableId(file)
    }
    async beforeRun(ids) {
      if (!mocker) return
      await mocker.resolveMocks()
      for (const id of new Set([
        ...ids,
        ...this.externals.keys(),
        ...this.externalErrors.keys(),
      ])) {
        if (this.moduleCache.has(id)) continue
        const mock = mocker.getDependencyMock(this.fileOf(id))
        if (mock) this.mocked.set(id, await this.createMock(id, mock))
        else this.mocked.delete(id)
      }
    }
    async createMock(id, mock) {
      if (mock.type === 'manual')
        return mocker.callFunctionMock(this.fileOf(id), this.fileOf(id), mock)
      if (mock.type === 'redirect') return this.import(mock.redirect)
      return this.automock(this.actual(id), mock.type)
    }
    automock(actual, type) {
      const Object = mocker.primitives.Object
      const exports = Object.create(null)
      Object.defineProperty(exports, Symbol.toStringTag, {
        value: 'Module',
        configurable: true,
        writable: true,
      })
      mocker.mockObject(actual, exports, type)
      return exports
    }
    // the module itself, not its mock: its factory runs again under another id
    actual(id) {
      if (this.externals.has(id)) return this.externals.get(id)
      if (this.externalErrors.has(id)) throw this.externalErrors.get(id)
      const actualId = `${id}?vitest_actual`
      if (!this.moduleCache.has(actualId)) {
        const factory = this.factories.get(id)
        if (!factory)
          throw new Error(
            `[vitest] ${id} is not in the module graph of this test file`,
          )
        factory(actualId)
      }
      return this.loadExports(actualId)
    }
    initModule(id) {
      if (this.mocked.has(id) && !this.moduleCache.has(id)) {
        this.registerModule(id, { exports: this.mocked.get(id) })
        return this.loadExports(id)
      }
      return super.initModule(id)
    }
    // Externals load through Vitest's evaluator, as with the classic runner: its CommonJS interop
    // (`deps.interopDefault`) unwraps `exports.__esModule` + `exports.default`. Vite's own runner
    // does no such interop, so Rolldown's runner does not either.
    importNative(id, importer) {
      const evaluator = testRunner.moduleRunner.evaluator
      if (!evaluator?.runExternalModule || !nodePath.isAbsolute(id))
        return super.importNative(id, importer)
      return evaluator.runExternalModule(id)
    }
    reset() {
      super.reset()
      for (const id of [...this.moduleCache.keys()])
        if (id.endsWith('?vitest_actual')) this.removeModuleCache(id)
    }
  }
  const runner = new VitestRolldownRunner({
    root,
    // the payload source maps' `sources` are relative to the output directory
    outDir: await state.rpc.rolldownRunnerOutDir(environment),
    transport: {
      renderPatch: (query) => state.rpc.rolldownRunnerPatch(environment, query),
      renderModuleRunnerEntry: (file, query) =>
        state.rpc.rolldownRunnerEntry(environment, file, query),
      // `import(x)` with a specifier computed at runtime, resolved from its importer
      resolveDynamicImport: (specifier, importer) =>
        state.rpc.rolldownRunnerResolve(environment, specifier, importer),
    },
  })
  globalThis.__vitestRolldownRunner = runner
  // Vitest takes the importer of `vi.mock` from the stack, before source maps: inside a payload it is
  // the payload file. `vi.mock` is called from the test file (hoisted or not), so resolve from there.
  const mockerOptions = mocker?.options
  if (mockerOptions && !mockerOptions.__rolldownResolveId) {
    const resolveId = mockerOptions.resolveId
    mockerOptions.__rolldownResolveId = resolveId
    mockerOptions.resolveId = (rawId, importer) => {
      const current = globalThis.__vitestRolldownRunner
      if (current?.sourceMaps.has(importer)) importer = current.testFile
      return resolveId(rawId, importer)
    }
  }
  runner.testFile = filepath
  if (mocker) {
    mocker.importActual = async (rawId, importer) => {
      const { id: file } = await mocker.resolveId(rawId, importer)
      return runner.actual(runner.idOf(file))
    }
    mocker.importMock = async (rawId, importer) => {
      const { id: file } = await mocker.resolveId(rawId, importer)
      const id = runner.idOf(file)
      await mocker.resolveMocks()
      const mock = mocker.getDependencyMock(file)
      if (mock?.type === 'manual')
        return mocker.callFunctionMock(file, file, mock)
      if (mock?.type === 'redirect') return runner.import(mock.redirect)
      const redirect = mocker.findMockRedirect(file, false)
      if (redirect) return runner.import(redirect)
      return runner.automock(runner.actual(id), mock?.type ?? 'automock')
    }
  }
  return runner.import(filepath)
}
