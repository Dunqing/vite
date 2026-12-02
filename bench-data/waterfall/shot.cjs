const { chromium } = require('playwright')
;(async () => {
  const b = await chromium.launch()
  for (const t of ['light', 'dark']) {
    const p = await b.newPage({
      deviceScaleFactor: 2,
      viewport: { width: 960, height: 700 },
    })
    await p.goto('file:///tmp/claude-0/wf/waterfall-' + t + '.svg')
    const el = await p.$('svg')
    await el.screenshot({ path: '/tmp/claude-0/wf/waterfall-' + t + '.png' })
  }
  await b.close()
})()
