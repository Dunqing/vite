import { ModuleRunner as Base } from '/home/user/rolldown/packages/rolldown/dist/experimental-module-runner.mjs';
import fs from 'node:fs';
export class ModuleRunner extends Base {
  served = new Map(); originals = new Map();
  constructor(o) {
    super(o);
    queueMicrotask(() => {
      const orig = this.fileOf.bind(this);
      this.fileOf = (id) => { const f = orig(id); if (this.resolvedExt?.has(id)) return this.resolvedExt.get(id); if (this.isExternal(id) || id.startsWith('\\0') || id.startsWith('\0')) return f; return fs.existsSync(f.split('?')[0]) ? f : id; };
      const cm = this.createMock.bind(this);
      const im = this.initModule.bind(this), le = this.loadExports.bind(this);
      const actualSync = (id) => {
        if (this.externals.has(id)) return this.externals.get(id);
        if (this.externalErrors.has(id)) throw this.externalErrors.get(id);
        const a = id + '?vitest_actual';
        if (!this.moduleCache.has(a)) this.factories.get(id)(a);
        return le(a);
      };
      this.initModule = (id) => (this.creating.has(id) && !this.mocked.has(id) && !this.moduleCache.has(id)) ? actualSync(id) : im(id);
      this.loadExports = (id) => (this.creating.has(id) && !this.mocked.has(id) && !this.moduleCache.has(id)) ? actualSync(id) : le(id);
      const resolved = this.resolvedExt = new Map();
      const br = this.beforeRun.bind(this);
      this.beforeRun = async (ids) => {
        const m = globalThis.__vitest_mocker__;
        for (const id of new Set([...ids, ...this.externals.keys(), ...this.externalErrors.keys(), ...this.loadedExternals])) {
          if (m && this.isExternal(id) && !id.startsWith('/') && !id.startsWith('node:') && !resolved.has(id)) {
            try { const r = (await m.resolveId(id, this.testFile)).id; process.stderr.write('[RES] '+id+' -> '+r+'\n'); resolved.set(id, r.includes('/node_modules/') ? r : id); } catch { resolved.set(id, id); }
          }
        }
        return br(ids);
      };
      const act = this.actual.bind(this);
      this.actual = async (id) => { const r = await act(id); const mod = this.moduleCache.get(id + '?vitest_actual'); return mod?.isCommonJs ? this.__toESM(r, 1) : r; };

      this.createMock = (id, mock) => this.createMock2(id, mock).then((r) => { this.served.set(id, mock); return r; });
      this.createMock2 = (id, mock) => { const m = globalThis.__vitest_mocker__; if (mock.type === 'manual') { const f = this.fileOf(id); return m.callFunctionMock(m.getMockPath(f), m.getMockPath(f), mock, []); }
        if (mock.type !== 'automock' && mock.type !== 'autospy') return cm(id, mock);
        const Obj = m.primitives.Object; const exports = Obj.create(null);
        Obj.defineProperty(exports, Symbol.toStringTag, { value: 'Module', configurable: true, writable: true });
        this.mocked.set(id, exports);
        return this.actual(id).then((a) => { m.mockObject(a, exports, mock.type); return exports; });
      };
      const reset = this.reset.bind(this);
      this.reset = () => { reset(); this.served.clear(); this.originals.clear(); };
    });
  }
  async swap(id) {
    const m = globalThis.__vitest_mocker__;
    if (!m || !this.fileOf || !this.moduleCache.has(id)) return;
    await m.resolveMocks();
    const mock = m.getDependencyMock(this.fileOf(id));
    const served = this.served.get(id);
    if (mock === served) return;
    if (!served && !this.originals.has(id)) this.originals.set(id, this.moduleCache.get(id));
    if (mock) {
      let exports;
      try { exports = await this.createMock(id, mock); } catch (e) { this.mocked.delete(id); this.removeModuleCache(id); this.served.delete(id); throw e; }
      this.mocked.set(id, exports);
      this.moduleCache.delete(id); this.lazyRequests.delete(id);
      this.registerModule(id, { exports });
    } else {
      this.mocked.delete(id);
      const o = this.originals.get(id);
      this.lazyRequests.delete(id);
      if (o) { this.moduleCache.set(id, o); this.originals.delete(id); } else this.removeModuleCache(id);
    }
    this.served.set(id, mock);
  }
  async requestLazy(id, n) {
    await this.swap(id);
    const selfImport = this.creating?.has(id) && !this.mocked.has(id);
    const r = await super.requestLazy(id, n);
    if (selfImport) { this.lazyRequests.delete(id); return r; }
    const m = globalThis.__vitest_mocker__;
    if (m && this.fileOf && !this.served.has(id)) this.served.set(id, m.getDependencyMock(this.fileOf(id)));
    return r;
  }
  async importExternal(id, imp) {
    await this.swap(id);
    const r = await super.importExternal(id, imp);
    const m = globalThis.__vitest_mocker__;
    if (m && this.fileOf && !this.served.has(id)) this.served.set(id, m.getDependencyMock(this.fileOf(id)));
    return r;
  }
}
