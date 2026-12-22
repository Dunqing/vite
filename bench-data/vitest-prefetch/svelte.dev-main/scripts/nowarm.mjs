// nowarm.mjs <on|off>: control only. Make Vitest's fetchWarmModules return an empty snapshot.
import fs from 'node:fs'
const pnpm = '/home/user/w/app/node_modules/.pnpm'
const on = process.argv[2] === 'on'
let n = 0
for (const d of fs.readdirSync(pnpm).filter((d) => d.startsWith('vitest@'))) {
  const dir = `${pnpm}/${d}/node_modules/vitest/dist/chunks`
  for (const name of fs.readdirSync(dir)) {
    const f = `${dir}/${name}`
    if (!on) {
      if (name.endsWith('.nowarm-orig')) {
        const t = f.slice(0, -'.nowarm-orig'.length)
        fs.rmSync(t)
        fs.renameSync(f, t)
        n++
      }
      continue
    }
    if (!name.endsWith('.js')) continue
    const s = fs.readFileSync(f, 'utf8')
    if (!s.includes('return warm;\n')) continue
    fs.copyFileSync(f, f + '.nowarm-orig')
    fs.rmSync(f) // new inode, pnpm may hardlink
    fs.writeFileSync(f, s.replace('return warm;\n', 'return {};\n'))
    n++
  }
}
if (n !== 2) throw new Error(`expected 2 files, got ${n}`)
console.log(on ? 'nowarm on' : 'nowarm off')
