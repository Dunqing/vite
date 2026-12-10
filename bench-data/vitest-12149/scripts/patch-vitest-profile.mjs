// Investigation only (nuxt/INVESTIGATION.md): time the Rolldown engine's compileEntry in the server RPC and
// return it with the payload as `prof.compileMs` (read by rolldownProfiled in vitest-rolldown-runner.js).
// Inert without RMR_PROFILE. Apply after patch-vitest5-rolldown-module-runner.mjs.
//   node patch-vitest-profile.mjs <vitest package dir>
import fs from 'node:fs'
import path from 'node:path'
const chunks = path.join(process.argv[2], 'dist/chunks')
const a = '\t\t\tconst out = await engine.compileEntry(proxyId, clientId);\n'
const b = 'dir: resolve(config.root, config.build.outDir) };'
for (const f of fs.readdirSync(chunks)) {
  const file = path.join(chunks, f)
  const src = fs.readFileSync(file, 'utf8')
  if (!src.includes(a) || src.includes('/*rmr-prof*/')) continue
  fs.writeFileSync(
    file,
    src
      .replace(
        a,
        `\t\t\tconst __t0 = performance.now(); /*rmr-prof*/\n${a}\t\t\tconst __ms = performance.now() - __t0;\n`,
      )
      .replace(
        b,
        `${b.slice(0, -2)}, prof: process.env.RMR_PROFILE ? { compileMs: __ms } : undefined };`,
      ),
  )
  console.log('patched', f)
}
