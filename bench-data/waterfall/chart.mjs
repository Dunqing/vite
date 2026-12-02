import fs from 'node:fs'
const [mainFile, pfFile, theme, out] = process.argv.slice(2)
const T =
  theme === 'dark'
    ? {
        bg: '#191919',
        text: '#efefef',
        text2: '#9c9c9c',
        grid: '#333333',
        axis: '#555555',
        fetch: '#338ced',
        evalc: '#e76624',
      }
    : {
        bg: '#ffffff',
        text: '#191919',
        text2: '#666666',
        grid: '#ececec',
        axis: '#bdbdbd',
        fetch: '#257de0',
        evalc: '#f47230',
      }
const order = [
  'm0',
  'm1',
  'm4',
  'm10',
  'm5',
  'm2',
  'm6',
  'm11',
  'm7',
  'm3',
  'm8',
  'm12',
  'm13',
  'm14',
  'm9',
]
const depth = {
  m0: 0,
  m1: 1,
  m2: 1,
  m3: 1,
  m4: 2,
  m5: 2,
  m6: 2,
  m7: 2,
  m8: 2,
  m9: 2,
  m10: 3,
  m11: 3,
  m12: 3,
  m13: 3,
  m14: 4,
}
const load = (f) => {
  const d = JSON.parse(fs.readFileSync(f, 'utf8'))
  const r = (x) => x - d.start
  const by = (arr) =>
    Object.fromEntries(
      arr.map((x) => [
        x.id.replace('/src/', '').replace('.ts', ''),
        { s: r(x.s), e: r(x.e) },
      ]),
    )
  return { total: d.end - d.start, f: by(d.fetches), ev: by(d.evals) }
}
const panels = [
  ['main: each import fetched when evaluation reaches it', load(mainFile)],
  [
    'this branch: static imports fetched ahead, evaluated in the same order',
    load(pfFile),
  ],
]
const W = 960,
  left = 120,
  right = 40,
  rowH = 17,
  xmax = 140
const plotW = W - left - right,
  x = (ms) => left + (ms / xmax) * plotW
const panelH = order.length * rowH + 58
const top = 86,
  H = top + panels.length * panelH + 40
let s = `<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}" viewBox="0 0 ${W} ${H}" font-family="Inter, -apple-system, Segoe UI, Helvetica, Arial, sans-serif">`
s += `<rect width="${W}" height="${H}" fill="${T.bg}"/>`
s += `<text x="24" y="34" font-size="20" font-weight="600" fill="${T.text}">Loading a 15-module graph through the module runner</text>`
s += `<text x="24" y="58" font-size="13" fill="${T.text2}">Runner in a worker, fetchModule over postMessage (as in Vitest), cold transforms, ~100-line TS modules. Median run of 5.</text>`
// legend
const ly = 76
s += `<rect x="24" y="${ly - 9}" width="22" height="10" rx="2" fill="${T.fetch}"/><text x="52" y="${ly}" font-size="12" fill="${T.text}">fetchModule round trip</text>`
s += `<circle cx="214" cy="${ly - 4}" r="4.5" fill="${T.evalc}" stroke="${T.bg}" stroke-width="2"/><text x="226" y="${ly}" font-size="12" fill="${T.text}">module finished evaluating</text>`
panels.forEach(([title, d], p) => {
  const y0 = top + p * panelH + 24
  s += `<text x="24" y="${y0}" font-size="14" font-weight="600" fill="${T.text}">${title}</text>`
  const gy = y0 + 12,
    gh = order.length * rowH
  for (let t = 0; t <= xmax; t += 20) {
    s += `<line x1="${x(t)}" x2="${x(t)}" y1="${gy}" y2="${gy + gh}" stroke="${T.grid}"/>`
    s += `<text x="${x(t)}" y="${gy + gh + 15}" font-size="11" fill="${T.text2}" text-anchor="middle">${t} ms</text>`
  }
  order.forEach((m, i) => {
    const cy = gy + i * rowH + rowH / 2
    s += `<text x="${24 + depth[m] * 12}" y="${cy + 4}" font-size="12" fill="${T.text2}">${m}.ts</text>`
    const f = d.f[m]
    s += `<rect x="${x(f.s)}" y="${cy - 5}" width="${Math.max(2, x(f.e) - x(f.s) - 1)}" height="10" rx="2" fill="${T.fetch}"/>`
    s += `<circle cx="${x(d.ev[m].e)}" cy="${cy}" r="4.5" fill="${T.evalc}" stroke="${T.bg}" stroke-width="2"/>`
  })
  const tx = x(d.total)
  s += `<line x1="${tx}" x2="${tx}" y1="${gy - 4}" y2="${gy + gh}" stroke="${T.text}" stroke-dasharray="3 3"/>`
  s += `<text x="${tx + 6}" y="${gy + 8}" font-size="12" font-weight="600" fill="${T.text}">done: ${d.total.toFixed(0)} ms</text>`
})
s += `<text x="24" y="${H - 14}" font-size="11" fill="${T.text2}">Rows in evaluation order, indented by import depth. vitejs/vite main 342ad04 (module runner same as 7ef42b1) vs Dunqing/vite feat/module-runner-prefetch 0bf75df.</text>`
s += `</svg>`
fs.writeFileSync(out, s)
