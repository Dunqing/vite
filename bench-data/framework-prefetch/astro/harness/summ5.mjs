// node summ5.mjs <results.jsonl> [firstRound=1]: per page, medians per side and paired per-round ratios vs M,
// with M2/M as the A/A control. "beyond A/A" counts rounds where 1 - X/M > |M2/M - 1|.
import fs from 'node:fs'
const first = +(process.argv[3] ?? 1)
const all = fs
  .readFileSync(process.argv[2], 'utf8')
  .trim()
  .split('\n')
  .map(JSON.parse)
const rows = all.filter((r) => r.round >= first)
const med = (a) => {
  a = [...a].sort((x, y) => x - y)
  return a.length % 2
    ? a[a.length >> 1]
    : (a[a.length / 2 - 1] + a[a.length / 2]) / 2
}
const f = (a) =>
  `${med(a).toFixed(3)} (${Math.min(...a).toFixed(3)}-${Math.max(...a).toFixed(3)})`
const SIDES = ['M', 'M2', 'MP', 'P', 'PP']
const expect = { M: false, M2: false, MP: false, P: true, PP: true }
for (const page of [...new Set(rows.map((r) => r.page))]) {
  const sel = rows.filter((r) => r.page === page)
  const bad = sel.filter(
    (r) =>
      r.error ||
      r.status?.some((s) => s !== 200) ||
      r.vite?.prefetch !== expect[r.side] ||
      !!r.pre?.ssr !== (r.side === 'MP' || r.side === 'PP'),
  )
  const by = {}
  for (const r of sel) if (!bad.includes(r)) (by[r.round] ??= {})[r.side] = r
  const pr = Object.values(by).filter((b) => SIDES.every((s) => b[s]))
  const sizes = [
    ...new Set(sel.filter((r) => !bad.includes(r)).map((r) => r.bytes)),
  ]
  console.log(
    `\n${page}: excluded ${bad.length}, complete rounds ${pr.length}, cold-response sizes ${sizes.join(',')}`,
  )
  for (const s of SIDES) {
    const x = sel.filter((r) => r.side === s && !bad.includes(r))
    if (x.length)
      console.log(
        `  ${s.padEnd(2)} n=${x.length} cold ms med ${med(x.map((r) => r.cold_ms))} (${x.map((r) => r.cold_ms).join(',')}) ready ${med(x.map((r) => r.ready_ms))} rss MiB ${med(x.map((r) => r.peak_rss_mib))} transforms ${JSON.stringify(x[0].transforms)} fetches ${[...new Set(x.map((r) => JSON.stringify(r.fetches)))].join(' | ')}`,
      )
  }
  if (!pr.length) continue
  const aa = (b) => Math.abs(b.M2.cold_ms / b.M.cold_ms - 1)
  for (const s of ['M2', 'MP', 'P', 'PP']) {
    const extra =
      s === 'M2'
        ? ''
        : `; faster beyond |M2/M-1| in ${pr.filter((b) => 1 - b[s].cold_ms / b.M.cold_ms > aa(b)).length}/${pr.length}`
    console.log(
      `  ${s}/M cold ${f(pr.map((b) => b[s].cold_ms / b.M.cold_ms))}${extra}; ready ${f(pr.map((b) => b[s].ready_ms / b.M.ready_ms))}; rss ${f(pr.map((b) => b[s].peak_rss_mib / b.M.peak_rss_mib))}`,
    )
  }
  console.log(`  PP/MP cold ${f(pr.map((b) => b.PP.cold_ms / b.MP.cold_ms))}`)
}
