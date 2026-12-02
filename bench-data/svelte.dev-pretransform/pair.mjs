// Paired per-round ratios against M for MP, B, BP and the A/A control M2.
// usage: node pair.mjs <dir> [rounds=8]
import { readFileSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'

const dir = process.argv[2]
const nRounds = +(process.argv[3] ?? 8)
const rows = readFileSync(join(dir, 'results.jsonl'), 'utf8')
  .trim()
  .split('\n')
  .map(JSON.parse)
const sides = ['MP', 'B', 'BP', 'M2']
const meters = {
  cold_ms: (r) => r.cold_ms,
  warm_ms: (r) => r.warm_ms,
  warm2_ms: (r) => r.warm2_ms,
  ready_ms: (r) => r.ready_ms,
  fetch_cold_calls: (r) => r.fetch_cold.calls,
  peak_rss_bytes: (r) => r.peak_rss_bytes,
}
const median = (xs) => {
  const a = xs.toSorted((x, y) => x - y)
  return (a[Math.floor((a.length - 1) / 2)] + a[Math.floor(a.length / 2)]) / 2
}
const fmt = (xs) =>
  `${median(xs).toFixed(3)} (${Math.min(...xs).toFixed(3)}–${Math.max(...xs).toFixed(3)})`
// Rounds where side/M is below (faster/smaller) or above 1 by more than that
// round's |M2/M - 1|.
const beyond = (pairs, side) =>
  `${pairs.filter((p) => 1 - p[side] > Math.abs(p.M2 - 1)).length}/${pairs.filter((p) => p[side] - 1 > Math.abs(p.M2 - 1)).length}`
const data = []
const csv = ['page,cache,metric,round,MP/M,B/M,BP/M,M2/M']
console.log(
  '| Page | Cache | Metric | MP/M | B/M | BP/M | M2/M | MP below/above beyond control | B below/above | BP below/above | MP share of B gain |',
)
console.log('|---|---|---|---|---|---|---|---|---|---|---|')
for (const page of ['/', '/tutorial/svelte/welcome-to-svelte']) {
  for (const cache of ['fresh', 'kept']) {
    const group = rows.filter((r) => r.page === page && r.cache === cache)
    const rounds = Map.groupBy(group, (r) => r.round)
    if (
      rounds.size !== nRounds ||
      [...rounds.values()].some(
        (rs) => rs.length !== 5 || rs.some((r) => r.error),
      )
    )
      throw new Error(`Incomplete rounds: ${page}, ${cache}`)
    for (const [metric, measure] of Object.entries(meters)) {
      const pairs = [...rounds].map(([round, rs]) => {
        const v = Object.fromEntries(rs.map((r) => [r.side, measure(r)]))
        const pair = { round }
        for (const s of sides) pair[s] = v[s] / v.M
        if (!sides.every((s) => Number.isFinite(pair[s])))
          throw new Error(`Invalid ratio ${page} ${cache} ${round} ${metric}`)
        csv.push(
          [
            page,
            cache,
            metric,
            round,
            ...sides.map((s) => pair[s].toFixed(6)),
          ].join(','),
        )
        return pair
      })
      const med = Object.fromEntries(
        sides.map((s) => [s, median(pairs.map((p) => p[s]))]),
      )
      // Fraction of B's paired-median reduction that MP reaches.
      const share = 1 - med.B !== 0 ? (1 - med.MP) / (1 - med.B) : NaN
      data.push({ page, cache, metric, pairs, median: med, mpShareOfB: share })
      console.log(
        `| ${page === '/' ? '`/`' : 'Tutorial'} | ${cache} | ${metric} | ${sides.map((s) => fmt(pairs.map((p) => p[s]))).join(' | ')} | ${beyond(pairs, 'MP')} | ${beyond(pairs, 'B')} | ${beyond(pairs, 'BP')} | ${metric === 'cold_ms' ? (share * 100).toFixed(0) + '%' : ''} |`,
      )
    }
  }
}
writeFileSync(join(dir, 'paired-ratios.csv'), csv.join('\n') + '\n')
writeFileSync(
  join(dir, 'paired-ratios.json'),
  JSON.stringify(data, null, 2) + '\n',
)
