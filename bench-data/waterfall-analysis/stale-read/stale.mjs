// L1 = import(entry1): entry1 imports slow (blocked) then x; x imports d. x and d are fetched ahead under L1.
// d is edited (1 -> 2) and invalidated, then L2 = import(entry2) -> x starts. L2 must read d = 2.
import fs from 'node:fs'
import path from 'node:path'
import { pathToFileURL } from 'node:url'
const [viteDir, mode = 'inproc'] = process.argv.slice(2)
const root = fs.mkdtempSync('/tmp/claude-0/stale-')
const w = (f, c) => fs.writeFileSync(path.join(root, f), c)
w(
  'entry1.js',
  `import './slow.js'\nimport { d } from './x.js'\nexport const v = d\n`,
)
w('entry2.js', `import { d } from './x.js'\nexport const v = d\n`)
w('slow.js', `export {}\n`)
w('x.js', `export { d } from './d.js'\n`)
w('d.js', `export const d = 1\n`)
const vite = await import(
  pathToFileURL(path.join(viteDir, 'dist/node/index.js')).href
)
let release
const gate = new Promise((r) => (release = r))
let slowSeen
const slowStarted = new Promise((r) => (slowSeen = r))
const server = await vite.createServer({
  root,
  configFile: false,
  logLevel: 'silent',
  appType: 'custom',
  server: { middlewareMode: true, hmr: false, ws: false, watch: null },
  plugins: [
    {
      name: 'gate',
      async transform(code, id) {
        if (id.endsWith('slow.js')) {
          slowSeen()
          await gate
        }
      },
    },
  ],
})
const env = server.environments.ssr
const of = env.fetchModule.bind(env)
env.fetchModule = async (...a) => {
  if (process.env.LOG) console.error('fetch>', a[0], a[2]?.cached)
  const r = await of(...a)
  if (process.env.LOG) console.error('fetch<', a[0], Object.keys(r).join('|'))
  return r
}
const runner = vite.createServerModuleRunner(env, { hmr: false })
const sleep = (ms) => new Promise((r) => setTimeout(r, ms))
const p1 = runner.import('/entry1.js')
await slowStarted
await sleep(200) // x and d fetched ahead meanwhile
w('d.js', `export const d = 2\n`)
const dm = await env.moduleGraph.getModuleByUrl('/d.js')
if (dm) env.moduleGraph.invalidateModule(dm)
// the server keeps x (as when x accepts updates of d), so the runner's check of x gets { cache: true }
if (process.env.KEEP_X) await env.transformRequest('/x.js')
const p2 = runner.import('/entry2.js')
await sleep(100)
release()
const [r1, r2] = await Promise.all([p1, p2])
console.log(JSON.stringify({ L1: r1.v, L2: r2.v, dInGraphBeforeEdit: !!dm }))
await server.close()
