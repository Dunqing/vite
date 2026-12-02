import fs from 'node:fs'
const edges = {
  0: [1, 2, 3],
  1: [4, 5],
  2: [6, 7],
  3: [8, 9],
  4: [10],
  6: [11],
  8: [12, 13],
  13: [14],
}
for (let i = 0; i <= 14; i++) {
  const deps = edges[i] ?? []
  let code = deps.map((d) => `import { v${d} } from './m${d}'\n`).join('')
  // some real TypeScript for the transform to chew on
  for (let f = 0; f < 20; f++) {
    code += `interface T${f} { a: number; b: string; c?: T${f}[] }\nexport function f${f}(x: T${f}, n: number = ${f}): number {\n  const xs: number[] = [x.a, n, ${f}]\n  return xs.map((y) => y * 2).reduce((p, q) => p + q, 0) + (x.c?.length ?? 0)\n}\n`
  }
  code += `export const v${i}: number = ${i}${deps.map((d) => ` + v${d}`).join('')}\n`
  fs.writeFileSync(`graph/src/m${i}.ts`, code)
}
