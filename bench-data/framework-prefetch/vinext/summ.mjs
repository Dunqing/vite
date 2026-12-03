// node summ.mjs <results.jsonl>: per page, medians per side and per-round ratios vs M,
// with M2/M as the A/A control. Round 0 (warm-up) is excluded.
import fs from 'node:fs'
const rows = fs
  .readFileSync(process.argv[2], 'utf8')
  .trim()
  .split('\n')
  .map(JSON.parse)
  .filter((r) => r.round > 0)
const SIDES = ['M', 'M2', 'MP', 'P', 'PP']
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
  console.log(
    `\n${page}: excluded ${bad.length}${bad.length ? ' ' + JSON.stringify(bad.map((r) => [r.round, r.side, r.status ?? r.error])) : ''}`,
  )
  for (const s of SIDES) {
    const x = sel.filter((r) => r.side === s && !bad.includes(r))
    if (!x.length) continue
    const uniq = (k) =>
      [...new Set(x.map((r) => JSON.stringify(r[k])))].join(' | ')
    console.log(
      `  ${s} n=${x.length} cold ms med ${med(x.map((r) => r.cold_ms))} (${x.map((r) => r.cold_ms).join(',')}) ready ${med(x.map((r) => r.ready_ms))} rss MiB ${med(x.map((r) => r.peak_rss_mib))} bytes ${uniq('bytes')}`,
    )
    console.log(
      `     transforms ${uniq('transforms')} fetches ${uniq('fetches')} runner ${uniq('verify') && [...new Set(x.map((r) => r.verify?.cf_runner_md5 + '/' + r.verify?.vite_head + '/prefetch=' + r.verify?.prefetch))].join(' | ')}`,
    )
  }
  const pr = Object.values(by).filter((b) => SIDES.every((s) => b[s]))
  if (!pr.length) continue
  console.log(`  ${pr.length} complete rounds`)
  for (const k of ['cold_ms', 'ready_ms', 'peak_rss_mib']) {
    const aa = pr.map((b) => b.M2[k] / b.M[k])
    console.log(`  ${k} vs M: M2 ${f(aa)}`)
    for (const s of ['MP', 'P', 'PP']) {
      const r = pr.map((b) => b[s][k] / b.M[k])
      const beat = pr.filter(
        (b) => 1 - b[s][k] / b.M[k] > Math.abs(b.M2[k] / b.M[k] - 1),
      ).length
      console.log(
        `    ${s} ${f(r)}${k === 'cold_ms' ? `; faster than M beyond |M2/M-1| in ${beat}/${pr.length}` : ''}`,
      )
    }
  }
  const pp = pr.map((b) => b.PP.cold_ms / b.MP.cold_ms)
  console.log(
    `  cold PP/MP ${f(pp)}; P/MP ${f(pr.map((b) => b.P.cold_ms / b.MP.cold_ms))}`,
  )
}
