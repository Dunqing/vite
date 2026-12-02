import { createHash } from 'node:crypto'
import { readFileSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'

const [dir, start, end] = process.argv.slice(2)
const rows = readFileSync(join(dir, 'results.jsonl'), 'utf8')
  .trim()
  .split('\n')
  .map(JSON.parse)
const sides = ['M', 'M2', 'MP', 'B', 'BP']
const pages = ['/', '/tutorial/svelte/welcome-to-svelte']
const caches = ['fresh', 'kept']
const expected = []
for (let round = +start; round <= +end; round++) {
  for (let k = 0; k < sides.length; k++) {
    const side = sides[(round + k + sides.length - 1) % sides.length]
    for (const page of pages)
      for (const cache of caches) expected.push({ round, side, page, cache })
  }
}
const fail = (message) => {
  console.error(message)
  process.exitCode = 1
}
if (rows.length !== expected.length)
  fail(`Expected ${expected.length} rows, got ${rows.length}`)
const hashes = new Map(pages.map((page) => [page, new Set()]))
const manifest = []
const diagnostics = []
const reruns = []
for (const [i, row] of rows.entries()) {
  const { round, side, page, cache } = row
  const tag = `${round}-${side}-${page.replace(/\W+/g, '_')}-${cache}`
  if (
    !expected[i] ||
    Object.keys(expected[i]).some((k) => row[k] !== expected[i][k])
  )
    fail(`${tag}: unexpected position`)
  if (row.error || row.status?.join(',') !== '200,200,200') {
    fail(`${tag}: unsuccessful responses`)
    continue
  }
  const rss = readFileSync(join(dir, 'rss', `${tag}.txt`), 'utf8')
  const peak = /^VmHWM:\s+(\d+) kB$/m.exec(rss)
  if (!peak || +peak[1] <= 0 || +peak[1] * 1024 !== row.peak_rss_bytes)
    fail(`${tag}: missing or inconsistent peak RSS`)
  if (
    !Number.isSafeInteger(row.fetch_cold?.calls) ||
    !Number.isSafeInteger(row.fetch_cold?.unique) ||
    row.fetch_cold.calls < row.fetch_cold.unique ||
    row.fetch_cold.unique <= 0
  )
    fail(`${tag}: missing or inconsistent cold fetchModule counts`)
  if (row.fetch_cold.ssrPreTransform !== (side === 'MP' || side === 'BP'))
    fail(`${tag}: ssr preTransformRequests not as expected`)
  const log = readFileSync(join(dir, 'logs', `${tag}.log`), 'utf8').replace(
    /\x1b\[[0-9;]*m/g,
    '',
  )
  for (const line of log.split('\n')) {
    if (/\b(?:warn(?:ing|ings)?|errors?|failed|exception)\b/i.test(line))
      diagnostics.push(`${tag}: ${line}`)
  }
  if (cache === 'kept' && /Forced re-optimization/.test(log)) reruns.push(tag)
  const html = readFileSync(join(dir, 'html', `${tag}.html`), 'utf8')
  const re = /\bversion: "\d{13}"/g
  if ([...html.matchAll(re)].length !== 1)
    fail(`${tag}: expected one SvelteKit version`)
  const hash = createHash('sha256')
    .update(html.replace(re, 'version: "TIMESTAMP"'))
    .digest('hex')
  hashes.get(page)?.add(hash)
  manifest.push(`${hash}  ${tag}.html`)
}
for (const [page, values] of hashes) {
  console.log(`${page}: ${values.size} normalized SHA-256 value(s)`)
  if (values.size !== 1)
    fail(`${page}: HTML differs after version normalization`)
}
console.log(
  `${rows.length} server starts; ${rows.filter((r) => r.status?.join(',') === '200,200,200').length * 3} HTTP 200 responses`,
)
console.log(
  `${diagnostics.length} error/warning lines; ${reruns.length} forced re-optimizations on kept runs`,
)
writeFileSync(
  join(dir, 'html-sha256-normalized.txt'),
  manifest.join('\n') + '\n',
)
writeFileSync(
  join(dir, 'server-diagnostics.txt'),
  diagnostics
    .concat(reruns.map((tag) => `${tag}: forced re-optimization on kept run`))
    .join('\n'),
)
