// node summ.mjs <results.jsonl> [firstRound=1]: per page, medians per side and per-round ratios vs M,
// with M2/M as the A/A control ("beyond" = 1 - X/M > |M2/M - 1| in that round).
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
const SIDES = ['M', 'M2', 'MP', 'P', 'PP']
const build = { M: 'M', M2: 'M2', MP: 'M', P: 'P', PP: 'P' }
const expect = {
  M: [false, false],
  M2: [false, false],
  MP: [false, true],
  P: [true, false],
  PP: [true, true],
}
for (const page of [...new Set(rows.map((r) => r.page))]) {
  const sel = rows.filter((r) => r.page === page)
  const bad = sel.filter(
    (r) =>
      r.error ||
      r.status?.some((s) => s !== 200) ||
      r.prefetch !== expect[r.side][0] ||
      r.pre?.ssr !== expect[r.side][1] ||
      !r.vite?.includes(`/vite-${build[r.side]}/`),
  )
  const by = {}
  for (const r of sel) if (!bad.includes(r)) (by[r.round] ??= {})[r.side] = r
  const pr = Object.values(by).filter((b) => SIDES.every((s) => b[s]))
  const sizes = [...new Set(sel.filter((r) => !r.error).map((r) => r.bytes))]
  console.log(
    `\n${page}: excluded ${bad.length}, complete rounds ${pr.length}, cold response bytes ${sizes.join('/')}`,
  )
  for (const s of SIDES) {
    const x = sel.filter((r) => r.side === s && !bad.includes(r))
    if (x.length)
      console.log(
        `  ${s.padEnd(2)} n=${x.length} cold ms med ${med(x.map((r) => r.cold_ms))} (${x.map((r) => r.cold_ms).join(',')}) ready ${med(x.map((r) => r.ready_ms))} rss MiB ${med(x.map((r) => r.peak_rss_mib))} transforms ${[...new Set(x.map((r) => JSON.stringify(r.transforms)))].join('|')} fetches ${[...new Set(x.map((r) => JSON.stringify(r.fetches)))].join('|')}`,
      )
  }
  if (!pr.length) continue
  for (const [k, name] of [
    ['cold_ms', 'cold'],
    ['ready_ms', 'ready'],
    ['peak_rss_mib', 'rss'],
  ]) {
    console.log(
      `  ${name}/M: ` +
        SIDES.slice(1)
          .map((s) => `${s} ${f(pr.map((b) => b[s][k] / b.M[k]))}`)
          .join('; '),
    )
  }
  console.log(
    '  cold faster than M beyond |M2/M-1|: ' +
      ['MP', 'P', 'PP']
        .map(
          (s) =>
            `${s} ${pr.filter((b) => 1 - b[s].cold_ms / b.M.cold_ms > Math.abs(b.M2.cold_ms / b.M.cold_ms - 1)).length}/${pr.length}`,
        )
        .join(', '),
  )
  console.log(
    '  cold slower than M beyond |M2/M-1|: ' +
      ['MP', 'P', 'PP']
        .map(
          (s) =>
            `${s} ${pr.filter((b) => b[s].cold_ms / b.M.cold_ms - 1 > Math.abs(b.M2.cold_ms / b.M.cold_ms - 1)).length}/${pr.length}`,
        )
        .join(', '),
  )
}
