// Median and min–max per side, page, and dependency-cache mode.
import { readFileSync } from 'node:fs'

const rows = readFileSync(process.argv[2], 'utf8')
  .trim()
  .split('\n')
  .map(JSON.parse)
const median = (values) => {
  const a = values.toSorted((x, y) => x - y)
  return (a[Math.floor((a.length - 1) / 2)] + a[Math.floor(a.length / 2)]) / 2
}
const fmt = (values, digits) =>
  `${median(values).toFixed(digits)} (${Math.min(...values).toFixed(digits)}–${Math.max(...values).toFixed(digits)})`
const fmtCalls = (values) =>
  `${median(values)} (${Math.min(...values)}–${Math.max(...values)})`
const pages = ['/', '/tutorial/svelte/welcome-to-svelte']
console.log(
  '| Page | Dep cache | Build | n | Cold ms | Warm 2nd ms | Warm 3rd ms | Ready ms | Cold fetchModule calls | Unique IDs | Peak RSS MiB |',
)
console.log('|---|---|---|---:|---:|---:|---:|---:|---:|---:|---:|')
for (const page of pages) {
  for (const cache of ['fresh', 'kept']) {
    for (const side of ['M', 'M2', 'MP', 'B', 'BP']) {
      const group = rows.filter(
        (r) => r.page === page && r.cache === cache && r.side === side,
      )
      if (
        group.length !== +(process.argv[3] ?? 8) ||
        group.some((r) => r.error)
      )
        throw new Error(`Incomplete group: ${page}, ${cache}, ${side}`)
      const timings = ['cold_ms', 'warm_ms', 'warm2_ms', 'ready_ms'].map(
        (key, i) =>
          fmt(
            group.map((r) => r[key]),
            i === 1 || i === 2 ? 1 : 0,
          ),
      )
      const calls = fmtCalls(group.map((r) => r.fetch_cold.calls))
      const unique = [...new Set(group.map((r) => r.fetch_cold.unique))]
        .sort((a, b) => a - b)
        .join('/')
      const rss = fmt(
        group.map((r) => r.peak_rss_bytes / 1024 ** 2),
        1,
      )
      console.log(
        `| ${page === '/' ? '`/`' : 'Tutorial'} | ${cache} | ${side} | ${group.length} | ${[...timings, calls, unique, rss].join(' | ')} |`,
      )
    }
  }
}
