import { nanoid } from 'nanoid/non-secure'
import { DevRuntime } from 'rolldown/experimental/runtime'
import type { Update } from '#types/hmrPayload'
import type { ModuleNamespace } from '#types/hot'
import { createIsBuiltin } from '../shared/builtin'
import {
  BundledDevHMRClient,
  BundledDevHMRContext,
} from '../shared/bundledDevHmr'
import { BUNDLED_DEV_HMR_PATCH_FILENAME } from '../shared/constants'
import { HMRClient, HMRContext, type HMRLogger } from '../shared/hmr'
import {
  type NormalizedModuleRunnerTransport,
  normalizeModuleRunnerTransport,
} from '../shared/moduleRunnerTransport'
import { analyzeImportedModDifference } from '../shared/ssrTransform'
import { cleanUrl, isPrimitive } from '../shared/utils'
import {
  ssrDynamicImportKey,
  ssrExportAllKey,
  ssrExportNameKey,
  ssrImportKey,
  ssrImportMetaKey,
  ssrModuleExportsKey,
  ssrRolldownRuntimeKey,
} from './constants'
import { createDefaultImportMeta } from './createImportMeta'
import { ESModulesEvaluator } from './esmEvaluator'
import type { EvaluatedModuleNode } from './evaluatedModules'
import { EvaluatedModules } from './evaluatedModules'
import { createHMRHandlerForRunner } from './hmrHandler'
import { hmrLogger, silentConsole } from './hmrLogger'
import { enableSourceMapSupport } from './sourcemap/index'
import type {
  ModuleEvaluator,
  ModuleRunnerContext,
  ModuleRunnerOptions,
  ResolvedResult,
  SSRImportMetadata,
} from './types'
import { posixDirname, posixJoin } from './utils'

interface ModuleRunnerDebugger {
  (formatter: unknown, ...args: unknown[]): void
}

export class ModuleRunner {
  public evaluatedModules: EvaluatedModules
  public hmrClient?: HMRClient
  /**
   * Set instead of a plain `hmrClient` when `rolldownRuntime` is enabled.
   * @internal
   */
  public _bundledDevHmrClient?: BundledDevHMRClient

  private readonly transport: NormalizedModuleRunnerTransport
  private readonly resetSourceMapSupport?: () => void
  private readonly concurrentModuleNodePromises = new Map<
    string,
    Promise<EvaluatedModuleNode>
  >()
  private isBuiltin?: (id: string) => boolean
  private builtinsPromise?: Promise<void>
  // Owned by the runner rather than bootstrapped from the bundle: the modules
  // receive it as the `__rolldown_runtime__` argument, so it has to exist
  // before the first one runs. It is per-runner on purpose — `ssrLoadModule`
  // has its own compat runner, and a global would collide.
  private rolldownDevRuntime?: DevRuntime
  /**
   * Set when the runtime needs a full reload but the runner has no HMR client
   * to receive one. The next `import()` then starts again from the current
   * output.
   */
  private rolldownDevRuntimeNeedsReset = false
  /**
   * The runtime that asked for each payload. A full reload can replace the
   * runtime while a request runs, and the payload must still run against the
   * runtime that asked for it: a Reload answer to an old request must not mark
   * the new runtime. Keyed by the payload's own module node, which is not in
   * the module graph, so the entry goes away with the node.
   */
  private payloadRuntimes = new WeakMap<EvaluatedModuleNode, DevRuntime>()
  /**
   * The module id of each payload URL whose sourcemap `cachedModule` kept,
   * until the runtime releases the payload (`onPayloadReleased`)
   */
  private payloadModuleIds = new Map<string, string>()
  // the load of each import chain, by the callstack `directRequest` passes down
  private readonly loads = new WeakMap<string[], ModuleLoad>()
  // the load that fetched each result; another load may evaluate the module
  // when it imported it while that fetch was in flight
  private readonly fetchedIn = new WeakMap<ResolvedResult, ModuleLoad>()
  // orders load starts and fetches ahead, see `directRequest`
  private seq = 0
  // fetches ahead that are running, and those waiting for a slot
  private prefetching = 0
  private readonly prefetchQueue: Prefetch[] = []

  private closed = false

  constructor(
    public options: ModuleRunnerOptions,
    public evaluator: ModuleEvaluator = new ESModulesEvaluator(),
    private debug?: ModuleRunnerDebugger | undefined,
  ) {
    this.evaluatedModules = options.evaluatedModules ?? new EvaluatedModules()
    this.transport = normalizeModuleRunnerTransport(options.transport)
    // independent of HMR: the bundle needs `__rolldown_runtime__` to execute
    // at all, so the runtime exists even when HMR is disabled
    let runtime: DevRuntime | undefined
    if (options.rolldownRuntime) {
      runtime = this.rolldownDevRuntime = this.createRolldownDevRuntime()
    }
    if (options.hmr !== false) {
      const optionsHmr = options.hmr ?? true
      const resolvedHmrLogger: HMRLogger =
        optionsHmr === true || optionsHmr.logger === undefined
          ? hmrLogger
          : optionsHmr.logger === false
            ? silentConsole
            : optionsHmr.logger
      const importUpdatedModule = ({ acceptedPath }: Update) =>
        this.import<ModuleNamespace>(acceptedPath)
      if (runtime) {
        this.hmrClient = this._bundledDevHmrClient = new BundledDevHMRClient(
          resolvedHmrLogger,
          this.transport,
          runtime,
          {
            partialAccept:
              optionsHmr !== true && optionsHmr.partialAccept === true,
            isFallbackPage: false,
            beforeApply: () => 'continue',
            importUpdatedModule,
          },
        )
      } else {
        this.hmrClient = new HMRClient(
          resolvedHmrLogger,
          this.transport,
          importUpdatedModule,
        )
      }
      if (!this.transport.connect) {
        throw new Error(
          'HMR is not supported by this runner transport, but `hmr` option was set to true',
        )
      }
      this.transport.connect(createHMRHandlerForRunner(this))
    } else {
      this.transport.connect?.()
    }
    if (runtime) {
      // registers this runner: the server sends HMR pushes (with a `seq` per
      // connection), build errors and the reloads it asks for only to
      // registered clients
      this.transport.send({
        type: 'custom',
        event: 'vite:client-connected',
        data: { clientId: runtime.clientId },
      })
    }
    if (options.sourcemapInterceptor !== false) {
      this.resetSourceMapSupport = enableSourceMapSupport(this)
    }
  }

  /**
   * URL to execute. Accepts file path, server path or id relative to the root.
   */
  public import<T = any>(url: string): Promise<T> {
    const callstack: string[] = []
    return this.inLoad(callstack, (load) =>
      this.importModule<T>(url, callstack, load),
    )
  }

  private async importModule<T>(
    url: string,
    callstack: string[],
    load: ModuleLoad,
  ): Promise<T> {
    if (this.rolldownDevRuntimeNeedsReset) {
      this.rolldownDevRuntimeNeedsReset = false
      await this._resetBundledDevRuntime()
    }
    const fetchedModule = await this.cachedModule(url, undefined, load)
    const exportsObject = await this.cachedRequest(
      fetchedModule.url,
      fetchedModule,
      callstack,
    )
    // A push can come before the entry is fetched, and the entry then runs the
    // code from before the push.
    if (this.rolldownDevRuntime?.missedUpdate()) {
      await this._bundledDevHmrClient?.catchUpMissedUpdates()
    }
    if (
      this.rolldownDevRuntime &&
      fetchedModule.meta &&
      'rolldownModuleId' in fetchedModule.meta &&
      fetchedModule.meta.rolldownModuleId &&
      this.rolldownDevRuntime.isExecuted(fetchedModule.meta.rolldownModuleId)
    ) {
      const loadedExports = this.rolldownDevRuntime.loadExports(
        fetchedModule.meta.rolldownModuleId,
      )
      fetchedModule.exports = loadedExports
      return loadedExports
    }
    return exportsObject
  }

  /**
   * Clear all caches including HMR listeners.
   */
  public clearCache(): void {
    this.evaluatedModules.clear()
    this.payloadModuleIds.clear()
    this.hmrClient?.clear()
  }

  /** @internal */
  public async _importPayload(
    runtime: DevRuntime,
    url: string,
  ): Promise<unknown> {
    try {
      // Not through `import()`: it can reset the runtime or wait for a
      // catch-up, and a catch-up can wait for this very pull. Not through
      // `cachedModule` either, so two runtimes never share one node.
      const mod = await this.getModuleInformation(
        url,
        undefined,
        undefined,
        undefined,
      )
      this.payloadRuntimes.set(mod, runtime)
      return await this.cachedRequest(url, mod)
    } finally {
      // A full reload replaced the runtime while the request ran. The old
      // runtime gets no more updates, so it would never release this payload.
      if (runtime !== this.rolldownDevRuntime) {
        this.releasePayload(url)
      }
    }
  }

  private releasePayload(url: string): void {
    const moduleId = this.payloadModuleIds.get(url)
    if (moduleId === undefined) return
    this.payloadModuleIds.delete(url)
    this.evaluatedModules.releaseSourceMap(moduleId)
  }

  /** @internal */
  public async _resetBundledDevRuntime(): Promise<void> {
    this.evaluatedModules.clear()
    this.payloadModuleIds.clear()
    this.moduleHotContexts.clear()

    const oldClientId = this.rolldownDevRuntime!.clientId
    const runtime = this.createRolldownDevRuntime()
    await this._bundledDevHmrClient?.resetForFullReload(runtime)
    if (this.closed) return
    this.rolldownDevRuntime = runtime
    await this.transport.invoke('resetBundledDevClient', [
      oldClientId,
      runtime.clientId,
    ])
  }

  /**
   * Clears all caches, removes all HMR listeners, drops the bundled dev
   * runtime, and resets source map support.
   * This method doesn't stop the HMR connection.
   */
  public async close(): Promise<void> {
    this.resetSourceMapSupport?.()
    this.clearCache()
    this.moduleHotContexts.clear()
    this.rolldownDevRuntime = undefined
    this.rolldownDevRuntimeNeedsReset = false
    this.hmrClient = undefined
    this._bundledDevHmrClient = undefined
    this.closed = true
    await this.transport.disconnect?.()
  }

  /**
   * Returns `true` if the runtime has been closed by calling `close()` method.
   */
  public isClosed(): boolean {
    return this.closed
  }

  private processImport(
    exports: Record<string, any>,
    fetchResult: ResolvedResult,
    metadata?: SSRImportMetadata,
  ) {
    if (!('externalize' in fetchResult)) {
      return exports
    }
    const { url, type } = fetchResult
    if (type !== 'module' && type !== 'commonjs') return exports
    analyzeImportedModDifference(exports, url, type, metadata)
    return exports
  }

  private isCircularRequest(
    mod: EvaluatedModuleNode,
    callstack: string[],
    visited = new Set<string>(),
  ): boolean {
    if (visited.has(mod.id)) {
      return false
    }
    visited.add(mod.id)

    for (const importedModuleId of mod.imports) {
      const importedModule =
        this.evaluatedModules.getModuleById(importedModuleId)
      if (!importedModule?.promise || importedModule.evaluated) {
        continue
      }

      if (callstack.includes(importedModuleId)) {
        return true
      }

      if (this.isCircularRequest(importedModule, callstack, visited)) {
        return true
      }
    }

    return false
  }

  private async cachedRequest(
    url: string,
    mod: EvaluatedModuleNode,
    callstack: string[] = [],
    metadata?: SSRImportMetadata,
  ): Promise<any> {
    const meta = mod.meta!
    const moduleId = meta.id

    const importee = callstack.at(-1)

    if (importee) mod.importers.add(importee)

    // fast path: already evaluated modules can't deadlock
    if (mod.evaluated && mod.promise) {
      return this.processImport(await mod.promise, meta, metadata)
    }

    if (mod.promise) {
      if (
        mod.exports &&
        (callstack.includes(moduleId) || this.isCircularRequest(mod, callstack))
      ) {
        return this.processImport(mod.exports, meta, metadata)
      }
      return this.processImport(await mod.promise, meta, metadata)
    }

    let debugTimer: any
    if (this.debug) {
      debugTimer = setTimeout(() => {
        const getStack = () =>
          `stack:\n${[...callstack, moduleId]
            .reverse()
            .map((p) => `  - ${p}`)
            .join('\n')}`

        this.debug!(
          `[module runner] module ${moduleId} takes over 2s to load.\n${getStack()}`,
        )
      }, 2000)
    }

    try {
      const promise = this.directRequest(url, mod, callstack)
      mod.promise = promise
      mod.evaluated = false
      return this.processImport(await promise, meta, metadata)
    } finally {
      mod.evaluated = true
      if (debugTimer) clearTimeout(debugTimer)
    }
  }

  private async cachedModule(
    url: string,
    importer?: string,
    load?: ModuleLoad,
  ): Promise<EvaluatedModuleNode> {
    let cached = this.concurrentModuleNodePromises.get(url)
    if (!cached) {
      const cachedModule = this.evaluatedModules.getModuleByUrl(url)
      cached = this.getModuleInformation(
        url,
        importer,
        cachedModule,
        load,
      ).finally(() => {
        this.concurrentModuleNodePromises.delete(url)
      })
      this.concurrentModuleNodePromises.set(url, cached)
    } else {
      this.debug?.('[module runner] using cached module info for', url)
    }

    return cached
  }

  private ensureBuiltins(): Promise<void> | undefined {
    if (this.isBuiltin) return

    this.builtinsPromise ??= (async () => {
      try {
        this.debug?.('[module runner] fetching builtins from server')
        const serializedBuiltins = await this.transport.invoke(
          'getBuiltins',
          [],
        )
        const builtins = serializedBuiltins.map((builtin) =>
          typeof builtin === 'object' && builtin && 'type' in builtin
            ? builtin.type === 'string'
              ? builtin.value
              : new RegExp(builtin.source, builtin.flags)
            : // NOTE: Vitest returns raw values instead of serialized ones
              builtin,
        )
        this.isBuiltin = createIsBuiltin(builtins)
        this.debug?.('[module runner] builtins loaded:', builtins)
      } finally {
        this.builtinsPromise = undefined
      }
    })()

    return this.builtinsPromise
  }

  private async getModuleInformation(
    url: string,
    importer: string | undefined,
    cachedModule: EvaluatedModuleNode | undefined,
    load: ModuleLoad | undefined,
  ): Promise<EvaluatedModuleNode> {
    if (this.closed) {
      throw new Error(`Vite module runner has been closed.`)
    }

    await this.ensureBuiltins()

    this.debug?.('[module runner] fetching', url)

    const isCached = !!(typeof cachedModule === 'object' && cachedModule.meta)

    const fetchedModule = // fast return for established externalized pattern
      (
        url.startsWith('data:') || this.isBuiltin?.(url)
          ? { externalize: url, type: 'builtin' }
          : await this.transport.invoke('fetchModule', [
              url,
              importer,
              {
                cached: isCached,
                startOffset: this.evaluator.startOffset,
                prefetch: true,
              },
            ])
      ) as ResolvedResult

    // `close()` can run while the fetch is pending
    if (this.closed) {
      throw new Error(`Vite module runner has been closed.`)
    }

    if ('cache' in fetchedModule) {
      if (!cachedModule || !cachedModule.meta) {
        throw new Error(
          `Module "${url}" was mistakenly invalidated during fetch phase.`,
        )
      }
      return cachedModule
    }

    const moduleId =
      'externalize' in fetchedModule
        ? fetchedModule.externalize
        : fetchedModule.id
    const moduleUrl = 'url' in fetchedModule ? fetchedModule.url : url
    const module = this.evaluatedModules.ensureModule(moduleId, moduleUrl)

    if ('invalidate' in fetchedModule && fetchedModule.invalidate) {
      this.evaluatedModules.invalidateModule(module)
      this.moduleHotContexts.delete(module.url)
    }

    fetchedModule.url = moduleUrl
    fetchedModule.id = moduleId
    module.meta = fetchedModule

    // The first chunk of the output is the entry. A later chunk can be from a
    // newer output, but the runner heard of every update since the entry.
    if (
      this.rolldownDevRuntime &&
      this.rolldownDevRuntime.knownGen < 0 &&
      'rolldownGeneration' in fetchedModule &&
      fetchedModule.rolldownGeneration !== undefined
    ) {
      this.rolldownDevRuntime.setOutputGeneration(
        fetchedModule.rolldownGeneration,
      )
    }

    this.prefetchImports(fetchedModule, load)

    // Do not keep payloads in memory. Each payload has a unique id, so its
    // sourcemap is kept only until the runtime releases the payload.
    if (module.url.startsWith(`/${BUNDLED_DEV_HMR_PATCH_FILENAME}?`)) {
      this.evaluatedModules.removeModule(module, { retainSourceMap: true })
      this.payloadModuleIds.set(module.url, module.id)
    }

    return module
  }

  // Results fetched ahead are dropped when the import settles, so a later
  // import asks the server again and never gets a module changed since.
  private async inLoad<T>(
    callstack: string[],
    run: (load: ModuleLoad) => Promise<T>,
  ): Promise<T> {
    const load: ModuleLoad = { start: ++this.seq, prefetched: new Map() }
    this.loads.set(callstack, load)
    try {
      return await run(load)
    } finally {
      for (const imports of load.prefetched!.values()) imports.clear()
      load.prefetched = undefined
    }
  }

  private prefetchImports(
    result: ResolvedResult,
    load: ModuleLoad | undefined,
    recheck = false,
  ): PrefetchedImports | undefined {
    const urls = 'staticImports' in result ? result.staticImports : undefined
    if (!urls || !load?.prefetched || this.closed) return
    const imports: PrefetchedImports = new Map()
    imports.issued = ++this.seq
    const importer = ('file' in result && result.file) || result.id
    for (const url of urls) {
      // other specifiers are resolved against the importer
      if (
        url[0] !== '/' ||
        (!recheck && this.evaluatedModules.getModuleByUrl(url)?.meta)
      ) {
        continue
      }
      this.debug?.('[module runner] prefetching', url)
      imports.set(url, this.queuePrefetch(url, importer, load, recheck))
    }
    this.drainPrefetches()
    if (imports.size && !recheck) {
      load.prefetched.set(result, imports)
      this.fetchedIn.set(result, load)
    }
    return imports
  }

  private async takePrefetched(
    imports: PrefetchedImports,
    url: string,
  ): Promise<EvaluatedModuleNode | undefined> {
    const prefetch = imports.get(url)
    imports.delete(url)
    // needed now: start it even when all slots are taken
    prefetch?.start()
    const mod = await prefetch?.promise
    if (mod?.meta && this.evaluatedModules.getModuleByUrl(url) === mod) {
      return mod
    }
  }

  // A module can have thousands of static imports (an icon set's index).
  // Fetching them all at once floods the transport: workerd's service binding
  // to the dev server loses requests when thousands are in flight. So at most
  // `MAX_PREFETCHES` run at once; the rest wait in order, and one that an
  // import needs starts at once.
  private queuePrefetch(
    url: string,
    importer: string,
    load: ModuleLoad,
    recheck: boolean,
  ): Prefetch {
    let resolve!: (mod: EvaluatedModuleNode | undefined) => void
    const prefetch: Prefetch = {
      started: false,
      promise: new Promise((r) => (resolve = r)),
      start: () => {
        if (prefetch.started) return
        prefetch.started = true
        // the import settled before this started: nothing will take it
        if (!load.prefetched || this.closed) return resolve(undefined)
        // fetched by another import while this one waited for a slot; a second
        // result could replace one that is about to be evaluated
        if (!recheck && this.evaluatedModules.getModuleByUrl(url)?.meta) {
          return resolve(undefined)
        }
        this.prefetching++
        // on error, the import fetches the module again and reports it
        this.cachedModule(url, importer, load)
          .catch(() => undefined)
          .then((mod) => {
            this.prefetching--
            this.drainPrefetches()
            resolve(mod)
          })
      },
    }
    this.prefetchQueue.push(prefetch)
    return prefetch
  }

  private drainPrefetches(): void {
    while (this.prefetching < MAX_PREFETCHES && this.prefetchQueue.length) {
      this.prefetchQueue.shift()!.start()
    }
  }

  // override is allowed, consider this a public API. Overrides must pass
  // `_callstack` on as is, or imports under it are not fetched ahead.
  protected async directRequest(
    url: string,
    mod: EvaluatedModuleNode,
    _callstack: string[],
  ): Promise<any> {
    const fetchResult = mod.meta!
    const moduleId = fetchResult.id
    const callstack = [..._callstack, moduleId]
    const load = this.loads.get(_callstack)
    if (load) this.loads.set(callstack, load)
    let prefetched = this.fetchedIn
      .get(fetchResult)
      ?.prefetched?.get(fetchResult)
    // Another import's results are only used when they were fetched after
    // this import started; older ones may miss a change since. This import
    // checks those modules with the server again, all at once.
    if (prefetched && (!load || prefetched.issued! < load.start)) {
      prefetched = this.prefetchImports(fetchResult, load, true)
    }

    const request = async (
      dep: string,
      metadata?: SSRImportMetadata,
      requestCallstack = callstack,
      requestLoad = load,
    ) => {
      const importer = ('file' in fetchResult && fetchResult.file) || moduleId
      // dynamic imports are not fetched ahead
      const imports = metadata?.isDynamicImport ? undefined : prefetched
      const depMod =
        (imports?.size && (await this.takePrefetched(imports, dep))) ||
        (await this.cachedModule(dep, importer, requestLoad))
      depMod.importers.add(moduleId)
      mod.imports.add(depMod.id)

      return this.cachedRequest(dep, depMod, requestCallstack, metadata)
    }

    const dynamicRequest = async (dep: string) => {
      // it's possible to provide an object with toString() method inside import()
      dep = String(dep)
      if (dep[0] === '.') {
        dep = posixJoin(posixDirname(url), dep)
      }
      // its own load, as it can outlive the one it started in
      const dynamicCallstack = [...callstack]
      return this.inLoad(dynamicCallstack, (dynamicLoad) =>
        request(dep, { isDynamicImport: true }, dynamicCallstack, dynamicLoad),
      )
    }

    if ('externalize' in fetchResult) {
      const { externalize } = fetchResult
      this.debug?.('[module runner] externalizing', externalize)
      const exports = await this.evaluator.runExternalModule(externalize)
      mod.exports = exports
      this.rolldownDevRuntime?.registerModule(externalize, { exports })
      return exports
    }

    const { code, file } = fetchResult

    if (code == null) {
      const importer = callstack[callstack.length - 2]
      throw new Error(
        `[module runner] Failed to load "${url}"${
          importer ? ` imported from ${importer}` : ''
        }`,
      )
    }

    const createImportMeta =
      this.options.createImportMeta ?? createDefaultImportMeta

    const modulePath = cleanUrl(file || moduleId)
    // disambiguate the `<UNIT>:/` on windows: see nodejs/node#31710
    const meta = await createImportMeta(modulePath)
    const exports = Object.create(null)
    Object.defineProperty(exports, Symbol.toStringTag, {
      value: 'Module',
      enumerable: false,
      configurable: false,
    })

    mod.exports = exports

    if (this.hmrClient) {
      Object.defineProperty(meta, 'hot', {
        enumerable: true,
        get: () => {
          return this.ensureModuleHotContext(mod.url)
        },
        set: (value) => {
          this.moduleHotContexts.set(mod.url, value)
        },
      })
    }

    const context: ModuleRunnerContext = {
      [ssrImportKey]: request,
      [ssrDynamicImportKey]: dynamicRequest,
      [ssrModuleExportsKey]: exports,
      [ssrExportAllKey]: (obj: any) => exportAll(exports, obj),
      [ssrExportNameKey]: (name, getter) =>
        Object.defineProperty(exports, name, {
          enumerable: true,
          configurable: true,
          get: getter,
        }),
      [ssrImportMetaKey]: meta,
      [ssrRolldownRuntimeKey]:
        this.payloadRuntimes.get(mod) ?? this.rolldownDevRuntime,
    }

    this.debug?.('[module runner] executing', meta.href)

    await this.evaluator.runInlinedModule(context, code, mod)

    return exports
  }

  private moduleHotContexts = new Map<string, HMRContext>()

  private createRolldownDevRuntime(): DevRuntime {
    class ViteDevRuntime extends DevRuntime {
      constructor(private readonly runner: ModuleRunner) {
        super(nanoid())
      }

      // the runner has no request header limit, so it never sends a query in a POST body
      override maxQueryLength = Infinity
      // unknown until the runner fetches the entry chunk
      override knownGen = -1

      // Rolldown's runtime uses `import` that will not be rewritten by the module runner transform
      override importPatch(url: string): Promise<unknown> {
        return this.runner._importPayload(this, url)
      }

      override hooks: DevRuntime['hooks'] = {
        createModuleHotContext: (id) =>
          this.runner.createBundledModuleHotContext(this, id),
        onModuleCacheRemoval: (id) =>
          this.runner._bundledDevHmrClient?.handleModuleCacheRemoval(id),
        // A replaced runtime can still finish a request it started. The
        // shared client serves the new runtime then, so it must not reload.
        onMissingFactory: (id) => {
          if (this.runner.rolldownDevRuntime !== this) return
          if (this.runner._bundledDevHmrClient) {
            this.runner._bundledDevHmrClient.handleMissingFactory(id)
          } else {
            this.runner.rolldownDevRuntimeNeedsReset = true
          }
        },
        onReloadNeeded: (reason) => {
          if (this.runner.rolldownDevRuntime !== this) return
          if (this.runner._bundledDevHmrClient) {
            this.runner._bundledDevHmrClient.handleReloadNeeded(reason)
          } else {
            this.runner.rolldownDevRuntimeNeedsReset = true
          }
        },
        onPayloadReleased: (url) => {
          if (this.runner.rolldownDevRuntime !== this) return
          this.runner.releasePayload(url)
        },
        onCaughtUp: () => {
          if (this.runner.rolldownDevRuntime !== this) return
          this.runner._bundledDevHmrClient?.catchUpMissedUpdates()
        },
      }
    }
    return new ViteDevRuntime(this)
  }

  /**
   * A module of the bundle asks for its hot context each time it runs. Like
   * the browser client, it gets a new context, which drops the accept
   * callbacks of the version that ran before. `hot.data` is kept.
   */
  // oxlint-disable-next-line no-unused-private-class-members used in hooks above
  private createBundledModuleHotContext(runtime: DevRuntime, id: string) {
    const client = this._bundledDevHmrClient
    if (!client) {
      return
    }
    // A replaced runtime can still run a module it requested. The shared
    // client serves the new runtime, so that module gets a context of its own
    // that no update reaches.
    if (runtime !== this.rolldownDevRuntime) {
      return new HMRContext(
        new HMRClient(client.logger, this.transport, () =>
          Promise.reject(new Error('a replaced runtime gets no updates')),
        ),
        id,
      )
    }
    const hotContext = new BundledDevHMRContext(client, id)
    this.moduleHotContexts.set(id, hotContext)
    return hotContext
  }

  private ensureModuleHotContext(url: string) {
    if (!this.hmrClient) {
      return
    }

    if (!this.moduleHotContexts.has(url)) {
      this.debug?.('[module runner] creating hmr context for', url)
      // in full-bundle mode `invalidate()` is resolved locally against the
      // rolldown runtime graph instead of being sent to the server
      const hotContext = this._bundledDevHmrClient
        ? new BundledDevHMRContext(this._bundledDevHmrClient, url)
        : new HMRContext(this.hmrClient, url)
      this.moduleHotContexts.set(url, hotContext)
    }
    return this.moduleHotContexts.get(url)
  }
}

interface ModuleLoad {
  start: number
  // imports fetched ahead, by importer fetch result; `undefined` once settled
  prefetched: Map<ResolvedResult, PrefetchedImports> | undefined
}

const MAX_PREFETCHES = 64

interface Prefetch {
  started: boolean
  promise: Promise<EvaluatedModuleNode | undefined>
  start: () => void
}

type PrefetchedImports = Map<string, Prefetch> & { issued?: number }

function exportAll(exports: any, sourceModule: any) {
  // when a module exports itself it causes
  // call stack error
  if (exports === sourceModule) return

  if (
    isPrimitive(sourceModule) ||
    Array.isArray(sourceModule) ||
    sourceModule instanceof Promise
  )
    return

  for (const key in sourceModule) {
    if (key !== 'default' && key !== '__esModule' && !(key in exports)) {
      try {
        Object.defineProperty(exports, key, {
          enumerable: true,
          configurable: true,
          get: () => sourceModule[key],
        })
      } catch {}
    }
  }
}
