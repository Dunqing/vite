// Vitest 5.1.x (ported from patch-vitest4-rolldown-module-runner.mjs): import test files through Rolldown's ModuleRunner (rolldown/experimental/module-runner)
// when VITEST_ROLLDOWN_MODULE_RUNNER=1. ROLLDOWN_MODULE_RUNNER_PATH points at experimental-module-runner.mjs.
// 1. server RPC: rolldownRunnerFetch / rolldownRunnerDelivered / rolldownRunnerResolve on the environment's bundled dev engine
// 2. TestRunner.importFile: files of the bundled environment (ssr) go through a ModuleRunner per test file,
//    setup files included (they run in the runner of the test file they set up); other environments stay classic
// 3. vi.resetModules also resets that runner
// 4. Vite's stack trace interceptor maps positions in payloads with the runner's source maps
// 5. the reporter's code frame: files the Rolldown engine transformed are not in Vite's module graph
// 7. Vitest's resolve RPC (the mocker's resolver) applies resolve.alias in a bundled environment
// 6. vi.mock / vi.doMock / vi.importActual / vi.importMock through the runner (VitestRolldownRunner)
//   node patch-vitest5-rolldown-module-runner.mjs <vitest package dir> [--revert]
import fs from 'node:fs'
import path from 'node:path'
const [dir, flag] = process.argv.slice(2)
const chunks = path.join(dir, 'dist/chunks')
const find = (needle) =>
  fs
    .readdirSync(chunks)
    .map((f) => path.join(chunks, f))
    .find(
      (f) => f.endsWith('.js') && fs.readFileSync(f, 'utf8').includes(needle),
    )
const cli = find('function createMethodsRPC(project, methodsOptions = {})')
const test = find('class TestRunner {')
const runnerChunk = find('class VitestModuleRunner extends')
const reporter = find(
  '// we are checking that this module was processed by us at one point',
)
const rolldownImportFileSource = fs
  .readFileSync(new URL('./vitest-rolldown-runner.js', import.meta.url), 'utf8')
  .trim()
const edits = [
  [
    cli,
    '\treturn {\n\t\tasync fetch(url, importer, environmentName, options, otelCarrier) {',
    `\tconst rolldownClients = new Set(); /*rmr4*/
\tconst rolldownEngine = async (environmentName) => { const bd = project.vite.environments[environmentName].bundledDev; await bd._waitForInitialBuildSuccess(); return bd.devEngine; };
\treturn {
\t\tasync rolldownRunnerFetch(environmentName, proxyId, clientId) { /*rmr4*/
\t\t\tconst engine = await rolldownEngine(environmentName);
\t\t\tif (!rolldownClients.has(clientId)) { rolldownClients.add(clientId); await engine.registerClient(clientId); }
\t\t\tconst out = await engine.compileEntry(proxyId, clientId);
\t\t\tconst config = project.vite.environments[environmentName].config;\n\t\t\treturn { code: out.code, filename: out.filename, map: out.sourcemap, dir: resolve(config.root, config.build.outDir) };
\t\t},
\t\tasync rolldownRunnerDelivered(environmentName, filename) { /*rmr4*/
\t\t\tawait (await rolldownEngine(environmentName)).notifyPayloadDelivered(filename);
\t\t},
\t\tasync rolldownRunnerResolve(environmentName, specifier, importer) { /*rmr4*/
\t\t\treturn (await rolldownEngine(environmentName)).resolveDynamicImport(specifier, importer);
\t\t},
\t\tasync fetch(url, importer, environmentName, options, otelCarrier) {`,
  ],
  [
    test,
    '\t\treturn this._otel.$(`vitest.module.import_${source === "setup" ? "setup" : "spec"}`',
    '\t\tif (process.env.VITEST_ROLLDOWN_MODULE_RUNNER === "1" && this.viteEnvironment === (process.env.VITEST_ROLLDOWN_ENVIRONMENT || "ssr")) return rolldownImportFile(this, filepath, source); /*rmr4*/\n\t\treturn this._otel.$(`vitest.module.import_${source === "setup" ? "setup" : "spec"}`',
  ],
  [
    test,
    'class TestRunner {',
    `${rolldownImportFileSource}
class TestRunner {`,
  ],
  [
    runnerChunk,
    '\t\t\tsourcemapInterceptor: "prepareStackTrace",',
    '\t\t\tsourcemapInterceptor: process.env.VITEST_ROLLDOWN_MODULE_RUNNER === "1" ? { retrieveSourceMap: (file) => globalThis.__vitestRolldownRunner?.getSourceMap(file) ?? null } : "prepareStackTrace", /*rmr4*/',
  ],
  [
    reporter,
    '\t\t\treturn Object.values(project.vite.environments || {}).some((environment) => {',
    '\t\t\treturn (process.env.VITEST_ROLLDOWN_MODULE_RUNNER === "1" && !stack.file.includes("/node_modules/") || Object.values(project.vite.environments || {}).some((environment) => { /*rmr4*/',
  ],
  [
    reporter,
    '\t\t\t\treturn [...environment.moduleGraph.getModulesByFile(stack.file)?.values() || []].some((module) => !!module.transformResult);\n\t\t\t}) && existsSync(stack.file);',
    '\t\t\t\treturn [...environment.moduleGraph.getModulesByFile(stack.file)?.values() || []].some((module) => !!module.transformResult);\n\t\t\t})) && existsSync(stack.file);',
  ],
  [
    test,
    '\t\tresetModules() {\n\t\t\tresetModules(state().evaluatedModules);',
    '\t\tresetModules() {\n\t\t\tresetModules(state().evaluatedModules);\n\t\t\tglobalThis.__vitestRolldownRunner?.reset(); /*rmr4*/',
  ],
  [
    cli,
    '\t\t\tconst resolved = await environment.pluginContainer.resolveId(id, importer);',
    // a bundled environment runs resolve.alias as a native Rolldown plugin, which the JS plugin
    // container (and so the mocker's resolve) skips: apply the aliases here
    '\t\t\tif (process.env.VITEST_ROLLDOWN_MODULE_RUNNER === "1" && environment.config.isBundled) for (const { find, replacement } of environment.config.resolve.alias) { if (typeof find === "string" ? id === find || id.startsWith(find + "/") : find.test(id)) { id = typeof find === "string" ? replacement + id.slice(find.length) : id.replace(find, replacement); break; } } /*rmr4*/\n\t\t\tconst resolved = await environment.pluginContainer.resolveId(id, importer);',
  ],
]
for (const file of new Set(edits.map((e) => e[0]))) {
  const orig = `${file}.rmr-orig`
  if (flag === '--revert') {
    if (fs.existsSync(orig)) {
      fs.rmSync(file)
      fs.copyFileSync(orig, file)
      fs.unlinkSync(orig)
    }
    continue
  }
  if (!fs.existsSync(orig)) fs.copyFileSync(file, orig)
  let src = fs.readFileSync(orig, 'utf8')
  for (const [f, from, to] of edits) {
    if (f !== file) continue
    if (src.split(from).length !== 2)
      throw new Error(`anchor not unique in ${file}: ${from}`)
    src = src.replace(from, to)
  }
  fs.rmSync(file)
  fs.writeFileSync(file, src) // fresh inode: pnpm hardlinks store files
  console.log('patched', path.basename(file))
}
