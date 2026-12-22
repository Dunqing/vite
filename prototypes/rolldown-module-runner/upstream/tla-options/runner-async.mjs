// Throwaway prototype of option B (TLA-OPTIONS.md): Rolldown's ModuleRunner that runs a static graph in dependency order
// and waits for an async module before the modules that import it. Factories stay synchronous.
// Use: ROLLDOWN_MODULE_RUNNER_PATH=<this file>, ROLLDOWN_MODULE_RUNNER_REAL=<the real module>.
// TLA_COUNT=<file> lists the roots, the async modules and the modules that had to wait, per process.
import { AsyncLocalStorage } from 'node:async_hooks'
import fs from 'node:fs'
const real = await import(process.env.ROLLDOWN_MODULE_RUNNER_REAL)
const COUNT = process.env.TLA_COUNT
const isAsync = (f) =>
  Object.prototype.toString.call(f) === '[object AsyncFunction]'
const { appendFileSync } = fs,
  seen = new Set(),
  { pid } = process
const note = (kind, id) => {
  if (COUNT && !seen.has(kind + id)) {
    seen.add(kind + id)
    appendFileSync(COUNT, `${pid}\t${kind}\t${id}\n`)
  }
}

export class ModuleRunner extends real.ModuleRunner {
  tlaScheduled = new Map() // module -> promise of its whole graph, while it is not settled
  orderEpoch = 0
  tlaBodies = new AsyncLocalStorage()
  staticDeps(id) {
    // A mocked module's own imports do not run.
    if (this.mocked?.has(id)) return []
    const f = this.factories.get(id)
    if (!f) return []
    // The rows do not tell `import` from `require()`; the real change adds that. The factory's text does.
    const edges = this.staticImports.get(id)?.edges ?? []
    if (!edges.length) return edges
    const text = Function.prototype.toString.call(f)
    return edges.filter(
      (d) =>
        text.includes(
          `\n\t\t__rolldown_runtime__.initModule(${JSON.stringify(d)});`,
        ) ||
        new RegExp(
          `^\\s*__rolldown_runtime__\\.initModule\\(${JSON.stringify(d).replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}\\);`,
          'm',
        ).test(text),
    )
  }
  reset(...args) {
    this.orderEpoch++
    this.tlaScheduled.clear()
    return super.reset(...args)
  }
  initModule(id) {
    const f = this.factories.get(id)
    if (!isAsync(f) || this.moduleCache.has(id)) return super.initModule(id)
    return this.tlaBodies.run({ id, up: this.tlaBodies.getStore() }, () =>
      super.initModule(id),
    )
  }
  async requestLazy(id, isNodeMode) {
    if (!this.moduleCache.has(id) && !this.lazyRequests.has(id)) {
      for (
        let i = 0;
        i < 2 && this.needsRequest(id) && this.nums.has(id);
        i++
      ) {
        this.throwIfReloadNeeded()
        await this.pullPatch(new Set(), new Set([id]))
      }
      const ids = this.modulesToRun(id)
      await this.beforeRun(ids)
      note('root', id)
      if (
        this.tlaScheduled.size ||
        ids.some((m) => isAsync(this.factories.get(m)) && !this.mocked?.has(m))
      ) {
        await this.runInOrder(id)
      }
    }
    return super.requestLazy(id, isNodeMode)
  }
  // Tarjan over the modules that did not run, dependencies first. A strongly connected component runs as one unit, by its
  // first module, as today. A component runs at once, or when the async components it imports have settled.
  runInOrder(root) {
    const epoch = this.orderEpoch,
      running = new Set()
    for (let b = this.tlaBodies.getStore(); b; b = b.up) running.add(b.id)
    const index = new Map(),
      low = new Map(),
      stack = [],
      on = new Set(),
      waits = new Map()
    let n = 0
    const pendingOf = (id) =>
      running.has(id)
        ? undefined
        : (waits.get(id) ??
          this.tlaScheduled.get(id) ??
          this.evaluating.get(id))
    const visit = (id) => {
      index.set(id, n)
      low.set(id, n++)
      stack.push(id)
      on.add(id)
      for (const dep of this.staticDeps(id)) {
        if (this.moduleCache.has(dep) || this.tlaScheduled.has(dep)) continue
        if (!index.has(dep)) {
          visit(dep)
          low.set(id, Math.min(low.get(id), low.get(dep)))
        } else if (on.has(dep))
          low.set(id, Math.min(low.get(id), index.get(dep)))
      }
      if (low.get(id) !== index.get(id)) return
      const members = []
      let m
      do {
        m = stack.pop()
        on.delete(m)
        members.push(m)
      } while (m !== id)
      const inside = new Set(members),
        before = new Set()
      for (const m of members)
        for (const dep of this.staticDeps(m))
          if (!inside.has(dep)) {
            const p = pendingOf(dep)
            if (p) before.add(p)
          }
      for (const m of members) {
        if (isAsync(this.factories.get(m)) && !this.mocked?.has(m))
          note('async', m)
        if (before.size) note('importer', m)
      }
      const run = () => {
        if (this.orderEpoch !== epoch) return
        this.initModule(id)
        const own = members.map((m) => this.evaluating.get(m)).filter(Boolean)
        return own.length ? Promise.all(own) : undefined
      }
      const p = before.size ? Promise.all(before).then(run) : run()
      if (p) {
        const settled = p.finally(() => {
          for (const m of members)
            if (this.tlaScheduled.get(m) === settled)
              this.tlaScheduled.delete(m)
        })
        settled.catch(() => {})
        for (const m of members) {
          waits.set(m, settled)
          this.tlaScheduled.set(m, settled)
        }
      }
    }
    visit(root)
    return waits.get(root)
  }
}
