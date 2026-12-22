// Count-only instrumentation of the installed Vitest dist, applied identically to every side.
//   server (node): rpc fetch / fetchWarmModules / prewarmModuleGraph counts, written to $BENCH_COUNTERS on exit
//   runner (workerd): copies the prefetch counters of a counting module runner onto the file task
// node patch-vitest-counters.mjs <vitest package dir>
import fs from 'node:fs'
const dir = `${process.argv[2]}/dist/chunks`
const edit = (needle, edits) => {
  const name = fs
    .readdirSync(dir)
    .find(
      (f) =>
        f.endsWith('.js') &&
        fs.readFileSync(`${dir}/${f}`, 'utf8').includes(needle),
    )
  if (!name) throw new Error(`not found: ${needle}`)
  const file = `${dir}/${name}`
  let src = fs.readFileSync(file, 'utf8')
  if (src.includes('__bench')) return console.log('already patched', name)
  for (const [from, to] of edits) {
    if (src.split(from).length !== 2)
      throw new Error(`anchor not unique in ${name}: ${from}`)
    src = src.replace(from, () => to)
  }
  fs.rmSync(file) // the file may be a hard link into the pnpm store
  fs.writeFileSync(file, src)
  console.log('patched', name)
}
edit('function createMethodsRPC(', [
  [
    'function createMethodsRPC(',
    `const __benchC = { fetch: 0, fetchPrefetchFlag: 0, fetchStaticImports: 0, warmCalls: 0, warmEntries: 0, warmEntriesStaticImports: 0, prewarm: 0 };
process.on('exit', () => { if (process.env.BENCH_COUNTERS) process.getBuiltinModule('node:fs').writeFileSync(process.env.BENCH_COUNTERS, JSON.stringify(__benchC)); });
function createMethodsRPC(`,
  ],
  [
    'return fetchModule(url, importer, getEnvironment(environmentName), options, otelCarrier);',
    `__benchC.fetch++; if (options?.prefetch) __benchC.fetchPrefetchFlag++;
			return fetchModule(url, importer, getEnvironment(environmentName), options, otelCarrier).then((r) => (r?.staticImports && __benchC.fetchStaticImports++, r));`,
  ],
  [
    'if (externals) for (const url in externals) warm[url] ??= externals[url];',
    `if (externals) for (const url in externals) warm[url] ??= externals[url];
			__benchC.warmCalls++; for (const v of new Set(Object.values(warm))) { __benchC.warmEntries++; if (v.staticImports) __benchC.warmEntriesStaticImports++; }`,
  ],
  [
    'async function prewarmModuleGraph(project, environment, files, fetchModule) {',
    'async function prewarmModuleGraph(project, environment, files, fetchModule) {\n\t__benchC.prewarm++;',
  ],
])
edit('const fetchAfterCollect = runner.getModuleFetchDuration?.();', [
  [
    'const fetchBeforeSetup = runner.getModuleFetchDuration?.();',
    'const __benchP0 = [globalThis.__benchPrefetchIssued ?? 0, globalThis.__benchPrefetchUsed ?? 0];\n\t\t\t\tconst fetchBeforeSetup = runner.getModuleFetchDuration?.();',
  ],
  [
    'const fetchAfterCollect = runner.getModuleFetchDuration?.();',
    'file.benchPrefetchIssued = (globalThis.__benchPrefetchIssued ?? 0) - __benchP0[0]; file.benchPrefetchUsed = (globalThis.__benchPrefetchUsed ?? 0) - __benchP0[1];\n\t\t\t\tconst fetchAfterCollect = runner.getModuleFetchDuration?.();',
  ],
])
