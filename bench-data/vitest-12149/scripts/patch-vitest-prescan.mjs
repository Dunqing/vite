// Experiment (nuxt/PRESCAN.md, option B): with RMR_PRESCAN=<list file>, scan every listed file's graph once
// before the first payload is served: one client, compileEntry for each file in turn (`<file>?rolldown-lazy=1`,
// the id ModuleRunner.import fetches). Per-file compiles of the test run then find their graphs scanned.
// The list holds absolute paths, one per line (setup file and test files). Every payload request waits for
// the prescan; its duration is written to RMR_PRESCAN_OUT (JSON) when set. Inert without RMR_PRESCAN.
// Apply after patch-vitest5-rolldown-module-runner.mjs.
//   node patch-vitest-prescan.mjs <vitest package dir>
import fs from 'node:fs'
import path from 'node:path'
const chunks = path.join(process.argv[2], 'dist/chunks')
const a =
  '\tconst rolldownEngine = async (environmentName) => { const bd = project.vite.environments[environmentName].bundledDev; await bd._waitForInitialBuildSuccess(); return bd.devEngine; };\n'
const b = `\tconst rolldownEngine = async (environmentName) => { const bd = project.vite.environments[environmentName].bundledDev; await bd._waitForInitialBuildSuccess(); if (process.env.RMR_PRESCAN) await (globalThis.__rmrPrescan ??= rolldownPrescan(bd.devEngine)); return bd.devEngine; }; /*rmr-prescan*/
\tasync function rolldownPrescan(engine) {
\t\tconst fs = await import("node:fs");
\t\tconst files = fs.readFileSync(process.env.RMR_PRESCAN, "utf8").split("\\n").map((l) => l.trim()).filter(Boolean);
\t\tconst clientId = "rmr-prescan", start = performance.now(), each = [], errors = [];
\t\tawait engine.registerClient(clientId);
\t\tfor (const file of files) {
\t\t\tconst s = performance.now();
\t\t\ttry {
\t\t\t\tconst out = await engine.compileEntry(\`\${file}?rolldown-lazy=1\`, clientId);
\t\t\t\tif (out.filename) await engine.notifyPayloadDelivered(out.filename);
\t\t\t} catch (e) { errors.push(file + ": " + String(e?.message ?? e).slice(0, 200)); }
\t\t\teach.push(performance.now() - s);
\t\t}
\t\tconst ms = performance.now() - start;
\t\tif (process.env.RMR_PRESCAN_OUT) fs.writeFileSync(process.env.RMR_PRESCAN_OUT, JSON.stringify({ files: files.length, ms, each, errors }));
\t}
\tif (process.env.RMR_PRESCAN && process.env.VITEST_ROLLDOWN_MODULE_RUNNER === "1") rolldownEngine(process.env.VITEST_ROLLDOWN_ENVIRONMENT || "ssr").catch(() => {});
`
for (const f of fs.readdirSync(chunks)) {
  const file = path.join(chunks, f)
  const src = fs.readFileSync(file, 'utf8')
  if (!src.includes(a) || src.includes('/*rmr-prescan*/')) continue
  fs.writeFileSync(file, src.replace(a, b))
  console.log('patched', f)
}
