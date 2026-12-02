import { readFileSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'

const dir = process.argv[2]
const rows = readFileSync(join(dir, 'results.jsonl'), 'utf8')
  .trim()
  .split('\n')
  .map(JSON.parse)
const meters = {
  cold_ms: (r) => r.cold_ms,
  warm_ms: (r) => r.warm_ms,
  warm2_ms: (r) => r.warm2_ms,
  ready_ms: (r) => r.ready_ms,
  fetch_cold_calls: (r) => r.fetch_cold.calls,
  peak_rss_bytes: (r) => r.peak_rss_bytes,
}
const summarize = (xs) => {
  const a = xs.toSorted((x, y) => x - y)
  return {
    min: a[0],
    median:
      (a[Math.floor((a.length - 1) / 2)] + a[Math.floor(a.length / 2)]) / 2,
    max: a.at(-1),
  }
}
const fmt = ({ min, median, max }) =>
  `${median.toFixed(3)} (${min.toFixed(3)}–${max.toFixed(3)})`
const signCounts = (pairs, side) => {
  const stronger = pairs.filter((p) => 1 - p[side] > Math.abs(p.A2 - 1)).length
  const weaker = pairs.filter((p) => p[side] - 1 > Math.abs(p.A2 - 1)).length
  return `${stronger}/${weaker}`
}
const data = []
const csv = ['page,cache,metric,round,B/A,A2/A,M/A']
console.log(
  '| Page | Cache | Metric | B/A | A2/A | M/A | B below/above beyond paired control | M below/above beyond paired control |',
)
console.log('|---|---|---|---|---|---|---|---|')
for (const page of ['/', '/tutorial/svelte/welcome-to-svelte']) {
  for (const cache of ['fresh', 'kept']) {
    const group = rows.filter((r) => r.page === page && r.cache === cache)
    const rounds = Map.groupBy(group, (r) => r.round)
    if (
      rounds.size !== 10 ||
      [...rounds.values()].some(
        (rs) => rs.length !== 4 || rs.some((r) => r.error),
      )
    )
      throw new Error(`Incomplete rounds: ${page}, ${cache}`)
    for (const [metric, measure] of Object.entries(meters)) {
      const pairs = [...rounds].map(([round, group]) => {
        const values = Object.fromEntries(
          group.map((r) => [r.side, measure(r)]),
        )
        const { A, A2, B, M } = values
        const pair = { round, B: B / A, A2: A2 / A, M: M / A }
        if (![pair.B, pair.A2, pair.M].every(Number.isFinite))
          throw new Error(
            `Invalid ratio for ${page}, ${cache}, round ${round}, ${metric}`,
          )
        csv.push(
          [
            page,
            cache,
            metric,
            round,
            pair.B.toFixed(6),
            pair.A2.toFixed(6),
            pair.M.toFixed(6),
          ].join(','),
        )
        return pair
      })
      const summary = Object.fromEntries(
        ['B', 'A2', 'M'].map((side) => [
          side,
          summarize(pairs.map((p) => p[side])),
        ]),
      )
      data.push({ page, cache, metric, pairs, summary })
      console.log(
        `| ${page === '/' ? '`/`' : 'Tutorial'} | ${cache} | ${metric} | ${fmt(summary.B)} | ${fmt(summary.A2)} | ${fmt(summary.M)} | ${signCounts(pairs, 'B')} | ${signCounts(pairs, 'M')} |`,
      )
    }
  }
}
writeFileSync(join(dir, 'paired-ratios.csv'), csv.join('\n') + '\n')
writeFileSync(
  join(dir, 'paired-ratios.json'),
  JSON.stringify(data, null, 2) + '\n',
)
