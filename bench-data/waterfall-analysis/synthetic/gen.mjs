// Generates a synthetic module graph: N TypeScript modules, each importing up
// to 3 later modules (seeded random, so shared deps and depth like an app),
// plus entry.ts importing the first 10.
import fs from 'node:fs'
import path from 'node:path'
const [dir, n = '1000'] = process.argv.slice(2)
const N = Number(n)
let seed = 42
const rand = () => (seed = (seed * 1103515245 + 12345) % 2 ** 31) / 2 ** 31
fs.rmSync(dir, { recursive: true, force: true })
fs.mkdirSync(path.join(dir, 'src'), { recursive: true })
for (let i = 0; i < N; i++) {
  const deps = new Set()
  for (let k = 0; k < 3 && i + 1 < N; k++) {
    const j = i + 1 + Math.floor(rand() * Math.min(60, N - i - 1))
    deps.add(j)
  }
  const imports = [...deps]
    .map((j) => `import { v as v${j} } from './m${j}'`)
    .join('\n')
  const sum = [...deps].map((j) => `v${j}`).join(' + ') || '0'
  const body = `
interface Item${i} { id: number; label: string }
const items: Item${i}[] = Array.from({ length: 8 }, (_, k) => ({ id: k, label: 'm${i}-' + k }))
export function describe${i}(x: number): string { return items.map((it) => it.label + x).join(',') }
export const v: number = ${i} + (${sum}) % 1000 + describe${i}(1).length
`
  fs.writeFileSync(path.join(dir, 'src', `m${i}.ts`), `${imports}\n${body}`)
}
fs.writeFileSync(
  path.join(dir, 'src', 'entry.ts'),
  Array.from(
    { length: Math.min(10, N) },
    (_, i) => `export { v as e${i} } from './m${i}'`,
  ).join('\n') + '\n',
)
console.log(`wrote ${N} modules to ${dir}`)
