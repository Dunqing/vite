// node vite-bundled-ssr.mjs: Vite rolldown-canary, ssr environment with isBundled: does a static importer wait?
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
const { createServer, createServerModuleRunner } =
  await import('/home/user/w/vite-M/packages/vite/dist/node/index.js')
const { cases } = await import('./cases.mjs')
for (const name of [
  'direct importer',
  'through a module',
  'rejection: the importer does not run',
  'import() inside a module',
]) {
  const { roots, ...files } = cases[name]
  const dir = fs.realpathSync(fs.mkdtempSync(os.tmpdir() + '/vssr-'))
  fs.writeFileSync(dir + '/package.json', '{"type":"module"}')
  for (const f in files) fs.writeFileSync(path.join(dir, f), files[f])
  globalThis.log = []
  process.removeAllListeners('unhandledRejection')
  process.on('unhandledRejection', (e) => log.push('unhandled ' + e.message))
  const server = await createServer({
    configFile: false,
    root: dir,
    logLevel: 'error',
    server: { middlewareMode: true, ws: false },
    environments: {
      ssr: {
        isBundled: true,
        build: { rolldownOptions: { input: { a: dir + '/a.js' } } },
      },
    },
  })
  try {
    const r = createServerModuleRunner(server.environments.ssr, { hmr: false })
    await Promise.race([
      r.import('/a.js').catch((e) => log.push('import failed: ' + e.message)),
      new Promise((r) => setTimeout(r, 5000)),
    ])
  } catch (e) {
    log.push('setup ' + e.message)
  }
  await new Promise((r) => setTimeout(r, 80))
  console.log(name, JSON.stringify(log).slice(0, 300))
  await server.close()
  fs.rmSync(dir, { recursive: true, force: true })
}
process.exit()
