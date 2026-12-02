import { readFileSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'

const dir = process.argv[2]
const rows = readFileSync(join(dir, 'results.jsonl'), 'utf8')
  .trim()
  .split('\n')
  .map(JSON.parse)
const median = (xs) => {
  const a = xs.toSorted((x, y) => x - y)
  return (a[Math.floor((a.length - 1) / 2)] + a[Math.floor(a.length / 2)]) / 2
}
const fmt = (xs) =>
  `${median(xs).toFixed(3)} (${Math.min(...xs).toFixed(3)}–${Math.max(...xs).toFixed(3)})`
const cols = ['cold_ms', 'warm_ms', 'warm2_ms', 'ready_ms']
const data = []
const csv = ['page,cache,metric,round,B/A,A2/A']
console.log(
  'Page | Cache | Metric | B/A | A2/A | B faster/slower | Faster/slower beyond paired control | Control max abs(Δ)',
)
for (const page of ['/', '/tutorial/svelte/welcome-to-svelte']) {
  for (const cache of ['fresh', 'kept']) {
    const group = rows.filter((x) => x.page === page && x.cache === cache)
    const rounds = Map.groupBy(group, (row) => row.round)
    const bCalls = group
      .filter((row) => row.side === 'B')
      .map((row) => row.fetch_cold.calls)
    for (const metric of cols) {
      const pairs = [...rounds].map(([round, group]) => {
        const { A, A2, B } = Object.fromEntries(
          group.map((row) => [row.side, row[metric]]),
        )
        const b = B / A,
          a2 = A2 / A
        csv.push(
          [page, cache, metric, round, b.toFixed(6), a2.toFixed(6)].join(','),
        )
        return { round, b, a2 }
      })
      const ba = pairs.map((p) => p.b),
        aa = pairs.map((p) => p.a2)
      const faster = pairs.filter((p) => p.b < 1).length
      const slower = pairs.filter((p) => p.b > 1).length
      const stronger = pairs.filter((p) => 1 - p.b > Math.abs(p.a2 - 1)).length
      const weaker = pairs.filter((p) => p.b - 1 > Math.abs(p.a2 - 1)).length
      console.log(
        `${page} | ${cache} | ${metric} | ${fmt(ba)} | ${fmt(aa)} | ${faster}/${slower} | ${stronger}/${weaker} | ${Math.max(...aa.map((x) => Math.abs(x - 1))).toFixed(3)}`,
      )
      data.push({
        page,
        cache,
        metric,
        pairs,
        b: { min: Math.min(...ba), median: median(ba), max: Math.max(...ba) },
        a2: { min: Math.min(...aa), median: median(aa), max: Math.max(...aa) },
      })
    }
    console.log(
      `fetchModule ${page} ${cache}: B ${median(bCalls)} (${Math.min(...bCalls)}–${Math.max(...bCalls)}); ${bCalls.filter((n) => n < (page === '/' ? 2037 : 2337)).length}/10 lower`,
    )
  }
}
writeFileSync(join(dir, 'paired-ratios.csv'), csv.join('\n') + '\n')
writeFileSync(
  join(dir, 'paired-ratios.json'),
  JSON.stringify(data, null, 2) + '\n',
)
