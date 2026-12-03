// node chart2.mjs > phases-and-cumulative.html-fragment
// Two theme-aware SVGs from the median traces: phase bars and modules evaluated over time.
import fs from 'node:fs'
const sides = [
  { key: 'M', file: 'runs3/M-3.json', label: 'Main', cls: 'c-m' },
  { key: 'MP', file: 'runs3/MP-1.json', label: 'Pre-transform', cls: 'c-t' },
  { key: 'P', file: 'runs3/P-2.json', label: 'Prefetch', cls: 'c-p' },
]
for (const s of sides) {
  const t = JSON.parse(fs.readFileSync(s.file))
  const q = t.reqs.find((r) => r.url === '/')
  const b = q.s
  const f = t.fetches.map((x) => ({ ...x, s: x.s - b, e: x.e - b }))
  const ev = t.evals.map((x) => ({ ...x, s: x.s - b, e: x.e - b }))
  const c = f.find((x) => x.url === '/src/lib/server/content.ts')
  const lastContent = Math.max(
    ...ev.filter((x) => String(x.id).startsWith('/content/')).map((x) => x.e),
  )
  const iv = f.map((x) => [x.s, x.e]).sort((a, z) => a[0] - z[0])
  let e0 = -1e9,
    gap = null
  for (const [st, e] of iv) {
    if (st - e0 > 100 && e0 > lastContent) {
      gap = [e0, st]
      break
    }
    e0 = Math.max(e0, e)
  }
  s.end = q.e - b
  s.phases = [
    ['startup', 0, c.e],
    ['content', c.e, lastContent],
    ['other', lastContent, gap[0]],
    ['idle', gap[0], gap[1]],
    ['other', gap[1], s.end],
  ]
  s.cum = ev
    .map((x) => x.e)
    .filter((x) => x <= s.end)
    .sort((a, z) => a - z)
}
const f1 = (v) => v.toFixed(1)
const W = 900,
  L = 120,
  R = 56,
  tmax = 4500
const X = (t) => L + (t / tmax) * (W - L - R)
const sec = (ms) => (ms / 1000).toFixed(2) + ' s'
// chart 1: phase bars
{
  const top = 10,
    rowH = 44,
    barH = 26,
    axisH = 26,
    H = top + sides.length * rowH + axisH
  let o = []
  for (let t = 0; t <= tmax; t += 500) {
    o.push(
      `<line x1="${f1(X(t))}" x2="${f1(X(t))}" y1="${top}" y2="${top + sides.length * rowH}" class="c-grid"/><text x="${f1(X(t))}" y="${H - 6}" text-anchor="middle" class="c-axis">${(t / 1000).toFixed(1)} s</text>`,
    )
  }
  sides.forEach((s, i) => {
    const y = top + i * rowH + (rowH - barH) / 2
    o.push(
      `<text x="${L - 10}" y="${y + barH / 2 + 4}" text-anchor="end" class="c-label">${s.label}</text>`,
    )
    for (const [k, a, z] of s.phases) {
      const x = X(a),
        w = Math.max(0, X(z) - X(a) - 2)
      o.push(
        `<rect x="${f1(x)}" y="${y}" width="${f1(w)}" height="${barH}" rx="3" class="ph-${k}${k === 'content' ? ' ' + s.cls + '-fill' : ''}"><title>${k}: ${sec(z - a)}</title></rect>`,
      )
      if (k !== 'other' && w > 42)
        o.push(
          `<text x="${f1(x + w / 2)}" y="${y + barH / 2 + 4}" text-anchor="middle" class="ph-text${k === 'content' ? ' ph-text-on' : ''}">${sec(z - a)}</text>`,
        )
    }
    o.push(
      `<text x="${f1(X(s.end) + 6)}" y="${y + barH / 2 + 4}" class="c-end">${sec(s.end)}</text>`,
    )
  })
  fs.writeFileSync(
    'phases.svg',
    `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${W} ${H}" width="${W}" height="${H}" role="img" aria-label="Phases of svelte.dev's first page load, per side">${o.join('')}</svg>`,
  )
}
// chart 2: modules evaluated over time
{
  const top = 14,
    plotH = 230,
    axisH = 28,
    H = top + plotH + axisH,
    n = 1614
  const Y = (v) => top + plotH - (v / n) * plotH
  let o = []
  for (let t = 0; t <= tmax; t += 500)
    o.push(
      `<line x1="${f1(X(t))}" x2="${f1(X(t))}" y1="${top}" y2="${top + plotH}" class="c-grid"/><text x="${f1(X(t))}" y="${H - 8}" text-anchor="middle" class="c-axis">${(t / 1000).toFixed(1)} s</text>`,
    )
  for (const v of [0, 400, 800, 1200, 1614])
    o.push(
      `<line x1="${L}" x2="${W - R}" y1="${f1(Y(v))}" y2="${f1(Y(v))}" class="c-grid"/><text x="${L - 10}" y="${f1(Y(v) + 4)}" text-anchor="end" class="c-axis">${v.toLocaleString('en')}</text>`,
    )
  const lx = L - 70
  o.push(
    `<text x="${lx}" y="${top + plotH / 2}" class="c-axis" transform="rotate(-90 ${lx} ${top + plotH / 2})" text-anchor="middle">modules evaluated</text>`,
  )
  for (const s of sides) {
    let d = `M${f1(X(0))} ${f1(Y(0))}`,
      prevY = Y(0)
    s.cum.forEach((t, i) => {
      const y = Y(i + 1)
      d += `H${f1(X(t))}V${f1(y)}`
    })
    d += `H${f1(X(s.end))}`
    o.push(
      `<path d="${d}" fill="none" stroke-width="2" class="${s.cls}-line"/>`,
    )
    o.push(
      `<circle cx="${f1(X(s.end))}" cy="${f1(Y(n))}" r="4" class="${s.cls}-dot"/>`,
    )
  }
  fs.writeFileSync(
    'cumulative.svg',
    `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${W} ${H}" width="${W}" height="${H}" role="img" aria-label="Modules evaluated over time on svelte.dev's first page load, per side">${o.join('')}</svg>`,
  )
}
console.log(
  JSON.stringify(
    sides.map((s) => [
      s.key,
      s.phases.map(([k, a, z]) => k + ':' + Math.round(z - a)).join(' '),
      Math.round(s.end),
    ]),
  ),
)
