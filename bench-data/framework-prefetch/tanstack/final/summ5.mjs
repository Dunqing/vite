// node summ5.mjs <results.jsonl> [firstRound=1]: per page, medians per side and paired per-round ratios vs M,
// with M2/M as the A/A control. "beat" = rounds where 1 - X/M > |M2/M - 1| (X faster than M beyond A/A).
import fs from 'node:fs'
const first = +(process.argv[3] ?? 1)
const rows = fs
  .readFileSync(process.argv[2], 'utf8')
  .trim()
  .split('\n')
  .map(JSON.parse)
  .filter((r) => r.round >= first)
const med = (a) => {
  a = [...a].sort((x, y) => x - y)
  return a.length % 2
    ? a[a.length >> 1]
    : (a[a.length / 2 - 1] + a[a.length / 2]) / 2
}
const f = (a) =>
  `${med(a).toFixed(3)} (${Math.min(...a).toFixed(3)}-${Math.max(...a).toFixed(3)})`
const SIDES = (process.env.BENCH_SIDES ?? 'M M2 MP P PP').split(' ')
for (const page of [...new Set(rows.map((r) => r.page))]) {
  const sel = rows.filter((r) => r.page === page)
  const bad = sel.filter((r) => r.error || r.status?.some((s) => s !== 200))
  const by = {}
  for (const r of sel) if (!bad.includes(r)) (by[r.round] ??= {})[r.side] = r
  const pr = Object.values(by).filter((b) => SIDES.every((s) => b[s]))
  console.log(
    `\n${page}: excluded ${bad.length}, complete rounds ${pr.length}, bytes ${[...new Set(sel.map((r) => r.bytes))].join('/')}`,
  )
  for (const s of SIDES) {
    const x = sel.filter((r) => r.side === s && !bad.includes(r))
    if (!x.length) continue
    const uniq = (k) =>
      [...new Set(x.map((r) => JSON.stringify(r[k])))].join(' | ')
    console.log(
      `  ${s.padEnd(2)} n=${x.length} cold ms med ${med(x.map((r) => r.cold_ms))} (${x.map((r) => r.cold_ms).join(',')}) ready ${med(x.map((r) => r.ready_ms))} rss MiB ${med(x.map((r) => r.peak_rss_mib))}`,
    )
    console.log(
      `     transforms ${uniq('transforms')}; fetches ${uniq('fetches')}; pre.ssr ${uniq('pre') && [...new Set(x.map((r) => r.pre?.ssr))].join('/')}; cf runner ${[...new Set(x.map((r) => r.swap?.cf_runner_md5))].join('/')}; runnerPrefetches.ssr ${[...new Set(x.map((r) => r.runnerPrefetches?.ssr))].join('/')}`,
    )
  }
  if (!pr.length) continue
  const aa = (b) => Math.abs(b.M2.cold_ms / b.M.cold_ms - 1)
  for (const s of [...SIDES.filter((x) => x !== 'M' && x !== 'M2'), 'M2']) {
    const r = (k) => pr.map((b) => b[s][k] / b.M[k])
    const beat =
      s === 'M2'
        ? ''
        : `; faster than M beyond |M2/M-1| in ${pr.filter((b) => 1 - b[s].cold_ms / b.M.cold_ms > aa(b)).length}/${pr.length}`
    console.log(
      `  ${s.padEnd(2)}/M cold ${f(r('cold_ms'))}${beat}; ready ${f(r('ready_ms'))}; rss ${f(r('peak_rss_mib'))}`,
    )
  }
  if (SIDES.includes('PP'))
    console.log(
      `  PP/MP cold ${f(pr.map((b) => b.PP.cold_ms / b.MP.cold_ms))}; PP/P cold ${f(pr.map((b) => b.PP.cold_ms / b.P.cold_ms))}`,
    )
  if (SIDES.includes('FP'))
    console.log(`  FP/F cold ${f(pr.map((b) => b.FP.cold_ms / b.F.cold_ms))}`)
}
