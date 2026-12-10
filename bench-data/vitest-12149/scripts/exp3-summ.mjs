// Prescan experiment summary (nuxt/PRESCAN.md): load per file, N's server time per payload, bundler lock
// wait/hold per compileEntry, and the prescan's own time, from an exp-nuxt.sh run with LOCK=1 PROFILE=1.
//   node exp3-summ.mjs <out dir>
import fs from 'node:fs'
const dir = process.argv[2]
const read = (f) => JSON.parse(fs.readFileSync(`${dir}/${f}`, 'utf8'))
const lines = (f) =>
  fs.existsSync(`${dir}/${f}`)
    ? fs
        .readFileSync(`${dir}/${f}`, 'utf8')
        .trim()
        .split('\n')
        .filter(Boolean)
        .map((l) => JSON.parse(l))
    : []
const pct = (a, p) => {
  if (!a.length) return NaN
  const s = [...a].sort((x, y) => x - y)
  return s[Math.min(s.length - 1, Math.floor(p * s.length))]
}
const mean = (a) => a.reduce((s, x) => s + x, 0) / (a.length || 1)
const f1 = (x) => (Number.isFinite(x) ? x.toFixed(1) : '–')
const runs = fs
  .readdirSync(dir)
  .filter((f) => f.endsWith('.phase.json'))
  .map((f) => f.replace('.phase.json', ''))
const variants = [...new Set(runs.map((r) => r.replace(/-\d+$/, '')))]
const reps = [...new Set(runs.map((r) => +r.match(/-(\d+)$/)[1]))].sort()
const load = {},
  loadAdj = {}
console.log('## Load per file (ms), per rep\n')
console.log(
  '| variant | load per rep | mean | load excl. prescan wait per rep | mean |\n| --- | --- | --- | --- | --- |',
)
for (const v of variants) {
  load[v] = []
  loadAdj[v] = []
  for (const r of reps) {
    const tag = `${v}-${r}`
    if (!fs.existsSync(`${dir}/${tag}.phase.json`)) continue
    const ph = read(`${tag}.phase.json`)
    const n = ph.files.length
    let wait = 0
    // the first payload of the files that waited for the prescan: its fetch minus its own server time
    if (fs.existsSync(`${dir}/${tag}.prof`))
      for (const f of fs.readdirSync(`${dir}/${tag}.prof`))
        for (const rec of lines(`${tag}.prof/${f}`))
          if (
            rec.source === 'setup' &&
            v.includes('prescan') &&
            rec.fetchMs > 500
          )
            wait += rec.fetchMs - rec.serverMs
    load[v].push(ph.total.load / n)
    loadAdj[v].push((ph.total.load - wait) / n)
  }
  console.log(
    `| ${v} | ${load[v].map(f1).join(', ')} | ${f1(mean(load[v]))} | ${loadAdj[v].map(f1).join(', ')} | ${f1(mean(loadAdj[v]))} |`,
  )
}
const pair = (a, b, src = load) =>
  src[a] && src[b] ? src[a].map((x, i) => x - src[b][i]) : []
console.log('\n## Paired differences per rep (load ms/file)\n')
for (const [a, b, src, label] of [
  ['C2-24-12149', 'C-24-12149', load, ''],
  ['N-24-12149', 'C-24-12149', load, ''],
  ['N-24-12149-prescan', 'C-24-12149', load, ''],
  ['N-24-12149-prescan', 'N-24-12149', load, ''],
  ['N-24-12149-prescan', 'N-24-12149', loadAdj, ' (prescan wait excluded)'],
]) {
  const d = pair(a, b, src)
  if (d.length)
    console.log(
      `- ${a} − ${b}${label}: ${d.map((x) => (x > 0 ? '+' : '') + x.toFixed(1)).join(', ')} (mean ${f1(mean(d))})`,
    )
}
console.log(
  '\n## N: server time per payload (ms), lock per compileEntry (ms), all reps pooled\n',
)
console.log(
  '| variant | payloads | server mean | p50 | p90 | p99 | lock wait mean | p50 | p90 | p99 | hold mean | p90 | scan mean | render mean | first visits (scan > 0.05 ms) | their wait mean | their hold mean | repeat visits wait mean | repeat hold mean |',
)
console.log(
  '| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |',
)
for (const v of variants.filter((v) => v.startsWith('N'))) {
  const server = [],
    locks = []
  for (const r of reps) {
    const tag = `${v}-${r}`
    if (fs.existsSync(`${dir}/${tag}.prof`)) {
      const last = new Map()
      for (const f of fs.readdirSync(`${dir}/${tag}.prof`))
        for (const rec of lines(`${tag}.prof/${f}`)) last.set(rec.testFile, rec)
      for (const rec of last.values())
        server.push(...(rec.serverList ?? []).filter((x) => x != null))
    }
    locks.push(
      ...lines(`${tag}.lock.jsonl`).filter(
        (l) => l.op === 'compileEntry' && l.client !== 'rmr-prescan',
      ),
    )
  }
  const w = locks.map((l) => l.waitMs),
    h = locks.map((l) => l.holdMs)
  const first = locks.filter((l) => l.scanMs > 0.05),
    rep = locks.filter((l) => l.scanMs <= 0.05)
  console.log(
    `| ${v} | ${server.length} | ${f1(mean(server))} | ${f1(pct(server, 0.5))} | ${f1(pct(server, 0.9))} | ${f1(pct(server, 0.99))} | ${f1(mean(w))} | ${f1(pct(w, 0.5))} | ${f1(pct(w, 0.9))} | ${f1(pct(w, 0.99))} | ${f1(mean(h))} | ${f1(pct(h, 0.9))} | ${f1(mean(locks.map((l) => l.scanMs)))} | ${f1(mean(locks.map((l) => l.renderMs)))} | ${first.length} | ${f1(mean(first.map((l) => l.waitMs)))} | ${f1(mean(first.map((l) => l.holdMs)))} | ${f1(mean(rep.map((l) => l.waitMs)))} | ${f1(mean(rep.map((l) => l.holdMs)))} |`,
  )
}
console.log('\n## Prescan startup\n')
for (const r of reps) {
  const tag = `N-24-12149-prescan-${r}`
  if (!fs.existsSync(`${dir}/${tag}.prescan.json`)) continue
  const p = read(`${tag}.prescan.json`)
  const pl = lines(`${tag}.lock.jsonl`).filter(
    (l) => l.client === 'rmr-prescan',
  )
  console.log(
    `- rep ${r}: ${p.files} files in ${(p.ms / 1000).toFixed(2)} s, errors ${p.errors.length}; lock hold ${f1(pl.reduce((s, l) => s + l.holdMs, 0))} ms (scan ${f1(pl.reduce((s, l) => s + l.scanMs, 0))}, render ${f1(pl.reduce((s, l) => s + l.renderMs, 0))})`,
  )
}
