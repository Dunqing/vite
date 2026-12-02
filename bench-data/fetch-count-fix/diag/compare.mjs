// Per-URL fetchModule call counts: which URLs one run asks for more often than
// another, split by the `cached` flag. usage: node compare.mjs <base.json> <other.json>
import fs from 'node:fs'
const load = (f) => JSON.parse(fs.readFileSync(f, 'utf8')).fetch_cold.log
const count = (log) => {
  const m = new Map()
  for (let [id, cached] of log) {
    id = id.replace(/[?&]v=[0-9a-f]+/, '')
    const e = m.get(id) ?? { n: 0, cached: 0 }
    e.n++
    if (cached) e.cached++
    m.set(id, e)
  }
  return m
}
const [a, b] = process.argv.slice(2, 4).map((f) => count(load(f)))
let more = 0,
  less = 0,
  moreCached = 0
const extra = []
for (const [id, e] of b) {
  const d = e.n - (a.get(id)?.n ?? 0)
  if (d > 0) {
    more += d
    moreCached += Math.max(0, e.cached - (a.get(id)?.cached ?? 0))
    extra.push([d, id])
  }
  if (d < 0) less -= d
}
for (const [id, e] of a) if (!b.has(id)) less += e.n
// URLs asked more than once, and how many such repeat calls
const dup = (m) => [...m.values()].reduce((s, e) => s + e.n - 1, 0)
console.log(
  JSON.stringify({
    base_repeats: dup(a),
    other_repeats: dup(b),
    urls_more: extra.length,
    calls_more: more,
    of_which_cached_more: moreCached,
    calls_less: less,
  }),
)
extra.sort((x, y) => y[0] - x[0])
for (const [d, id] of extra.slice(0, +(process.argv[4] ?? 15)))
  console.log(`+${d} ${id}`)
