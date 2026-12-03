// node summ.mjs <results.jsonl>: per page, medians per side and per-round ratios vs M, with M2/M as the A/A control.
// Round 0 (warm-up) is excluded.
import fs from 'node:fs'
const rows = fs
  .readFileSync(process.argv[2], 'utf8')
  .trim()
  .split('\n')
  .map(JSON.parse)
  .filter((r) => r.round > 0)
const med = (a) => {
  a = [...a].sort((x, y) => x - y)
  return a.length % 2
    ? a[a.length >> 1]
    : (a[a.length / 2 - 1] + a[a.length / 2]) / 2
}
const f = (a) =>
  `${med(a).toFixed(3)} (${Math.min(...a).toFixed(3)}-${Math.max(...a).toFixed(3)})`
const uniq = (a) => [...new Set(a.map((x) => JSON.stringify(x)))].join(' | ')
const SIDES = ['M', 'M2', 'MP', 'P', 'PP']
for (const page of [...new Set(rows.map((r) => r.page))]) {
  const sel = rows.filter((r) => r.page === page)
  const bad = sel.filter(
    (r) => r.error || r.status?.some((s) => s !== 200) || !r.vite_ok,
  )
  const ok = sel.filter((r) => !bad.includes(r))
  const by = {}
  for (const r of ok) (by[r.round] ??= {})[r.side] = r
  const pr = Object.values(by).filter((b) => SIDES.every((s) => b[s]))
  console.log(
    `\n${page}: excluded ${bad.length}, complete rounds ${pr.length}, bytes ${uniq(ok.map((r) => r.bytes))}`,
  )
  for (const s of SIDES) {
    const x = ok.filter((r) => r.side === s)
    if (!x.length) continue
    console.log(
      `  ${s.padEnd(2)} n=${x.length} cold med ${med(x.map((r) => r.cold_ms))} (${x.map((r) => r.cold_ms).join(',')}) retries ${x.map((r) => r.cold_retries).join(',')} ready ${med(x.map((r) => r.ready_ms))} rss ${med(x.map((r) => r.peak_rss_mib))} MiB`,
    )
    console.log(
      `     transforms ${uniq(x.map((r) => r.transforms))}; fetches ${uniq(x.map((r) => r.fetches))}`,
    )
  }
  if (!pr.length) continue
  const aa = (b) => Math.abs(b.M2.cold_ms / b.M.cold_ms - 1)
  for (const s of ['M2', 'MP', 'P', 'PP']) {
    const ratio = (k) => pr.map((b) => b[s][k] / b.M[k])
    const beyond =
      s === 'M2'
        ? ''
        : `; faster than M beyond |M2/M-1| in ${pr.filter((b) => 1 - b[s].cold_ms / b.M.cold_ms > aa(b)).length}/${pr.length}`
    console.log(
      `  ${s.padEnd(2)}/M cold ${f(ratio('cold_ms'))}${beyond}; ready ${f(ratio('ready_ms'))}; rss ${f(ratio('peak_rss_mib'))}`,
    )
  }
  for (const [a, b] of [
    ['PP', 'MP'],
    ['PP', 'P'],
  ])
    console.log(
      `  ${a}/${b} cold ${f(pr.map((x) => x[a].cold_ms / x[b].cold_ms))}`,
    )
}
