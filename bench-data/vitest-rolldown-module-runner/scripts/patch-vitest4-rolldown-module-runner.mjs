// Vitest 4.1.x: import test files through Rolldown's ModuleRunner (rolldown/experimental/module-runner)
// when VITEST_ROLLDOWN_MODULE_RUNNER=1. ROLLDOWN_MODULE_RUNNER_PATH points at experimental-module-runner.mjs.
// 1. server RPC: rolldownRunnerFetch / rolldownRunnerDelivered on the environment's bundled dev engine
// 2. TestRunner.importFile: test files (not setup files) go through a ModuleRunner per test file
// 3. vi.resetModules also resets that runner
// 4. Vite's stack trace interceptor maps positions in payloads with the runner's source maps
// 5. the reporter's code frame: files the Rolldown engine transformed are not in Vite's module graph
//   node patch-vitest4-rolldown-module-runner.mjs <vitest package dir> [--revert]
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
\t\tasync fetch(url, importer, environmentName, options, otelCarrier) {`,
  ],
  [
    test,
    '\t\treturn this._otel.$(`vitest.module.import_${source === "setup" ? "setup" : "spec"}`',
    '\t\tif (process.env.VITEST_ROLLDOWN_MODULE_RUNNER === "1" && source !== "setup") return rolldownImportFile(this, filepath); /*rmr4*/\n\t\treturn this._otel.$(`vitest.module.import_${source === "setup" ? "setup" : "spec"}`',
  ],
  [
    test,
    'class TestRunner {',
    `async function rolldownImportFile(testRunner, filepath) { /*rmr4*/
\tconst { ModuleRunner } = await import(process.env.ROLLDOWN_MODULE_RUNNER_PATH);
\tconst state = testRunner.workerState;
\tconst environment = testRunner.viteEnvironment;
\tconst runner = new ModuleRunner({
\t\troot: process.cwd(),
\t\tclientId: \`vitest-\${process.pid}-\${Math.random().toString(36).slice(2)}\`,
\t\ttransport: {
\t\t\tfetchPayload: (proxyId, clientId) => state.rpc.rolldownRunnerFetch(environment, proxyId, clientId),
\t\t\tpayloadDelivered: (filename) => state.rpc.rolldownRunnerDelivered(environment, filename)
\t\t}
\t});
\tglobalThis.__vitestRolldownRunner = runner;
\treturn runner.import(filepath);
}
class TestRunner {`,
  ],
  [
    runnerChunk,
    '\t\t\tsourcemapInterceptor: "prepareStackTrace",',
    '\t\t\tsourcemapInterceptor: process.env.VITEST_ROLLDOWN_MODULE_RUNNER === "1" ? { retrieveSourceMap: (file) => globalThis.__vitestRolldownRunner?.getSourceMap(file) ?? null } : "prepareStackTrace", /*rmr4*/',
  ],
  [
    reporter,
    '\t\t\treturn [...Object.values(project._vite?.environments || {}), ...Object.values(project.browser?.vite.environments || {})].some((environment) => {',
    '\t\t\treturn (process.env.VITEST_ROLLDOWN_MODULE_RUNNER === "1" && !stack.file.includes("/node_modules/") || [...Object.values(project._vite?.environments || {}), ...Object.values(project.browser?.vite.environments || {})].some((environment) => { /*rmr4*/',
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
