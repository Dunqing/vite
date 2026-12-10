// Summarize render parts from a ROLLDOWN_DEV_LOCK_TIMING file: node parts.mjs <jsonl> [skip]
import fs from 'node:fs'
const [file, skip = 0] = process.argv.slice(2)
const r = fs
  .readFileSync(file, 'utf8')
  .trim()
  .split('\n')
  .map(JSON.parse)
  .slice(+skip)
  .filter((x) => x.ok && x.modules > 0)
const sum = (f) => r.reduce((a, x) => a + f(x), 0)
const n = r.length,
  mods = sum((x) => x.modules)
console.log(
  `records ${n}, modules/record ${(mods / n).toFixed(1)}, renderMs ${(sum((x) => x.renderMs) / n).toFixed(2)}, code KB ${(sum((x) => x.codeBytes) / n / 1e3).toFixed(0)}, map KB ${(sum((x) => x.mapBytes) / n / 1e3).toFixed(0)}`,
)
for (const k of Object.keys(r[0].render))
  console.log(
    k.padEnd(15),
    (sum((x) => x.render[k]) / n).toFixed(3).padStart(8),
    'ms/record',
    ((sum((x) => x.render[k]) / mods) * 1000).toFixed(1).padStart(7),
    'us/module',
  )
