// node summ2.mjs <results.jsonl>: per page/cache, medians and paired ratios vs M (M2 = A/A control)
import fs from 'node:fs'
const rows = fs
  .readFileSync(process.argv[2], 'utf8')
  .trim()
  .split('\n')
  .map(JSON.parse)
const bad = rows.filter(
  (r) => r.error || r.status?.some((s) => s !== 200) || r.rerun_status !== 200,
)
const ok = rows.filter((r) => !bad.includes(r))
const med = (a) => {
  const s = [...a].sort((x, y) => x - y)
  const n = s.length
  return n % 2 ? s[(n - 1) / 2] : (s[n / 2 - 1] + s[n / 2]) / 2
}
const rng = (a) =>
  `${med(a).toFixed(3)} (${Math.min(...a).toFixed(3)}-${Math.max(...a).toFixed(3)})`
const sides = ['M', 'M2', 'MP', 'E', 'B', 'P']
console.log(
  `rows ${rows.length}, excluded (error/non-200) ${bad.length}: ${bad.map((r) => `${r.round}/${r.side}/${r.page}/${r.cache}`).join(', ')}`,
)
for (const page of [...new Set(ok.map((r) => r.page))])
  for (const cache of ['fresh', 'kept']) {
    const sel = ok.filter((r) => r.page === page && r.cache === cache)
    const byRS = Object.fromEntries(sel.map((r) => [`${r.round}|${r.side}`, r]))
    const rounds = [...new Set(sel.map((r) => r.round))]
    console.log(
      `\n### ${page} ${cache}\n\n| side | n | cold ms med | cold/M med (min-max) | |M2/M-1| > ... rounds faster | peak RSS/M med (min-max) | rerun ms med | fetch calls med (min-max) | full med | cache hits med |\n|---|---|---|---|---|---|---|---|---|---|`,
    )
    for (const side of sides) {
      const rs = sel.filter((r) => r.side === side)
      if (!rs.length) continue
      const pr = rounds
        .map((k) => [byRS[`${k}|${side}`], byRS[`${k}|M`], byRS[`${k}|M2`]])
        .filter((x) => x.every(Boolean))
      const cr = pr.map(([s, m]) => s.cold_ms / m.cold_ms)
      const beyond = pr.filter(
        ([s, m, m2]) =>
          1 - s.cold_ms / m.cold_ms > Math.abs(m2.cold_ms / m.cold_ms - 1),
      ).length
      const rr = pr.map(([s, m]) => s.peak_rss_bytes / m.peak_rss_bytes)
      const calls = rs.map((r) => r.fetch_cold.calls)
      console.log(
        `| ${side} | ${rs.length} | ${med(rs.map((r) => r.cold_ms)).toFixed(0)} | ${rng(cr)} | ${side === 'M' ? '' : `${beyond}/${pr.length}`} | ${rng(rr)} | ${med(rs.map((r) => r.rerun_ms)).toFixed(0)} | ${med(calls)} (${Math.min(...calls)}-${Math.max(...calls)}) | ${med(rs.map((r) => r.fetch_cold.full))} | ${med(rs.map((r) => r.fetch_cold.cacheHits))} |`,
      )
    }
  }
