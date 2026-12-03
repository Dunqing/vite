// node summ.mjs <results.jsonl>: per page, medians and paired per-round on/off with off2/off control
import fs from 'node:fs'
const rows = fs
  .readFileSync(process.argv[2], 'utf8')
  .trim()
  .split('\n')
  .map(JSON.parse)
const med = (a) => {
  a = [...a].sort((x, y) => x - y)
  return a.length % 2
    ? a[a.length >> 1]
    : (a[a.length / 2 - 1] + a[a.length / 2]) / 2
}
const f = (a) =>
  `${med(a).toFixed(3)} (${Math.min(...a).toFixed(3)}-${Math.max(...a).toFixed(3)})`
for (const page of [...new Set(rows.map((r) => r.page))]) {
  const sel = rows.filter((r) => r.page === page)
  const bad = sel.filter((r) => r.error || r.status?.some((s) => s !== 200))
  const by = {}
  for (const r of sel) if (!bad.includes(r)) (by[r.round] ??= {})[r.side] = r
  const pr = Object.values(by).filter((b) => b.on && b.off && b.off2)
  console.log(`\n${page}: excluded ${bad.length}`)
  for (const s of ['off', 'off2', 'on']) {
    const x = sel.filter((r) => r.side === s && !bad.includes(r))
    if (x.length)
      console.log(
        `  ${s} n=${x.length} cold ms med ${med(x.map((r) => r.cold_ms))} (${x.map((r) => r.cold_ms).join(',')}) ready ${med(x.map((r) => r.ready_ms))} rss MiB ${med(x.map((r) => r.peak_rss_mib))} transforms ${JSON.stringify(x[0].transforms)} fetches ${JSON.stringify(x[0].fetches)}`,
      )
  }
  if (pr.length) {
    console.log(
      `  cold on/off ${f(pr.map((b) => b.on.cold_ms / b.off.cold_ms))}; off2/off ${f(pr.map((b) => b.off2.cold_ms / b.off.cold_ms))}; on faster beyond |off2/off-1| in ${pr.filter((b) => 1 - b.on.cold_ms / b.off.cold_ms > Math.abs(b.off2.cold_ms / b.off.cold_ms - 1)).length}/${pr.length}`,
    )
    console.log(
      `  rss on/off ${f(pr.map((b) => b.on.peak_rss_mib / b.off.peak_rss_mib))}; off2/off ${f(pr.map((b) => b.off2.peak_rss_mib / b.off.peak_rss_mib))}`,
    )
    console.log(
      `  ready on/off ${f(pr.map((b) => b.on.ready_ms / b.off.ready_ms))}; off2/off ${f(pr.map((b) => b.off2.ready_ms / b.off.ready_ms))}`,
    )
  }
}
