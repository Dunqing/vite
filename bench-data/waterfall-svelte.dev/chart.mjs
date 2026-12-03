// node chart.mjs <main.json> <prefetch.json> > waterfall.svg
// Theme-aware SVG: colors come from CSS classes the page defines (wf-*).
import fs from 'node:fs'
// args: <label> <trace.json> <cls> ... (one triple per panel)
const args = process.argv.slice(2)
const panels = []
for (let i = 0; i < args.length; i += 3)
  panels.push({ label: args[i], file: args[i + 1], cls: args[i + 2] })
const load = (f) => {
  const t = JSON.parse(fs.readFileSync(f))
  const req = t.reqs.find((r) => r.url === '/')
  const base = req.s
  const rows = t.fetches
    .filter((x) => x.kind === 'full')
    .map((x) => [x.s - base, x.e - base])
    .sort((a, b) => a[0] - b[0])
  const all = t.fetches.map((x) => [x.s - base, x.e - base])
  return { rows, all, end: req.e - base, n: t.fetches.length }
}
for (const p of panels) p.d = load(p.file)
const W = 900,
  L = 64,
  R = 24,
  tmax = Math.ceil(Math.max(...panels.map((p) => p.d.end)) / 500) * 500
const X = (t) => L + (t / tmax) * (W - L - R)
const stripH = 30,
  wfH = 170,
  gap = 14,
  headH = 22,
  panelH = headH + stripH + gap / 2 + wfH
const top = 8,
  axisH = 30
const N = panels.length
const plotBottom = top + (N - 1) * (panelH + gap * 2) + panelH
const H = plotBottom + axisH + 8
let out = []
const f1 = (v) => v.toFixed(1)
function inflight(all) {
  // step series of concurrent fetches, 10 ms bins
  const bins = Math.ceil(tmax / 10),
    c = new Array(bins).fill(0)
  for (const [s, e] of all)
    for (
      let b = Math.max(0, Math.floor(s / 10));
      b <= Math.min(bins - 1, Math.floor(e / 10));
      b++
    )
      c[b]++
  return c
}
function panel(d, y0, label, cls) {
  out.push(`<text x="${L}" y="${y0 + 14}" class="wf-title">${label}</text>`)
  out.push(
    `<text x="${W - R}" y="${y0 + 14}" text-anchor="end" class="wf-sub">${d.rows.length.toLocaleString('en')} modules · ${d.n.toLocaleString('en')} fetchModule calls · page done at ${(d.end / 1000).toFixed(2)} s</text>`,
  )
  const sy = y0 + headH,
    wy = sy + stripH + gap / 2
  // in-flight strip
  const c = inflight(d.all)
  const maxIn = Math.max(...c)
  let p = `M${f1(X(0))} ${f1(sy + stripH)}`
  c.forEach((v, i) => {
    const y = sy + stripH - (v / maxIn) * stripH
    p += `L${f1(X(i * 10))} ${f1(y)}L${f1(X(Math.min(tmax, (i + 1) * 10)))} ${f1(y)}`
  })
  p += `L${f1(X(tmax))} ${f1(sy + stripH)}Z`
  out.push(`<path d="${p}" class="${cls}-area"/>`)
  out.push(
    `<text x="${L - 8}" y="${sy + 10}" text-anchor="end" class="wf-axis">${maxIn}</text><text x="${L - 8}" y="${sy + stripH}" text-anchor="end" class="wf-axis">0</text>`,
  )
  // waterfall rows
  const pitch = wfH / d.rows.length
  let w = ''
  d.rows.forEach(([s, e], i) => {
    const y = wy + (i + 0.5) * pitch
    w += `M${f1(X(s))} ${y.toFixed(2)}H${f1(Math.max(X(e), X(s) + 0.8))}`
  })
  out.push(
    `<path d="${w}" class="${cls}-rows" stroke-width="${Math.max(pitch, 0.6).toFixed(2)}" fill="none"/>`,
  )
  out.push(
    `<line x1="${f1(X(d.end))}" x2="${f1(X(d.end))}" y1="${sy - 2}" y2="${wy + wfH}" class="wf-end"/>`,
  )
  out.push(
    `<text x="${f1(X(d.end) - 5)}" y="${wy + 10}" text-anchor="end" class="wf-axis">response sent</text>`,
  )
  out.push(
    `<text x="${L - 8}" y="${wy + 10}" text-anchor="end" class="wf-axis">first</text><text x="${L - 8}" y="${wy + wfH}" text-anchor="end" class="wf-axis">last</text>`,
  )
}
// grid
const gy0 = top,
  gy1 = plotBottom + 6
for (let t = 0; t <= tmax; t += 500) {
  out.push(
    `<line x1="${f1(X(t))}" x2="${f1(X(t))}" y1="${gy0 + headH}" y2="${gy1}" class="wf-grid"/>`,
  )
  out.push(
    `<text x="${f1(X(t))}" y="${gy1 + 18}" text-anchor="middle" class="wf-axis">${(t / 1000).toFixed(1)} s</text>`,
  )
}
panels.forEach((p, i) =>
  panel(p.d, top + i * (panelH + gap * 2), p.label, p.cls),
)
const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${W} ${H}" width="${W}" height="${H}" role="img" aria-label="Module fetch waterfall for svelte.dev's first server-rendered page: main, pre-transform and prefetch">${out.join('')}</svg>`
process.stdout.write(svg)
console.error(
  'tmax',
  tmax,
  'peaks',
  panels.map((p) => Math.max(...inflight(p.d.all))),
  'ends',
  panels.map((p) => Math.round(p.d.end)),
  'bytes',
  svg.length,
)
