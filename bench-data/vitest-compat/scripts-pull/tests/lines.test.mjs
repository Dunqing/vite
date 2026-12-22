// The line decoder against `@jridgewell/trace-mapping`: node --test tests/lines.test.mjs [PAYLOADS=<dir of {map} JSON files>]
import assert from 'node:assert/strict'
import fs from 'node:fs'
import { createRequire } from 'node:module'
import path from 'node:path'
import { test } from 'node:test'
const VITEST = process.env.VITEST_DIR ?? '/home/user/w/vitest'
const pnpm = path.join(VITEST, 'node_modules/.pnpm')
const from = (name) =>
  createRequire(
    path.join(
      pnpm,
      fs
        .readdirSync(pnpm)
        .find((d) => d.startsWith(name.replace('/', '+') + '@')),
      'node_modules',
      name,
      'package.json',
    ),
  )(name)
const { decode, encode } = from('@jridgewell/sourcemap-codec')
const { DecodedMap, getOriginalPosition } = await import(
  path.join(VITEST, 'packages/utils/dist/source-map.js')
)
const { RolldownPayloadLines, createRolldownLineMap, parseRolldownPayloadMap } =
  new Function(
    `${fs.readFileSync(new URL('../vitest-rolldown-payload-lines.js', import.meta.url), 'utf8')}
return { RolldownPayloadLines, createRolldownLineMap, parseRolldownPayloadMap }`,
  )()
let seed = 1
const random = (n) => (seed = (seed * 48271) % 2147483647) % n
function order(length) {
  const lines = Array.from({ length }, (_, i) => i)
  for (let i = length - 1; i > 0; i--) {
    const j = random(i + 1)
    ;[lines[i], lines[j]] = [lines[j], lines[i]]
  }
  return lines
}
function check(mappings) {
  const expected = decode(mappings)
  const lines = new RolldownPayloadLines(mappings)
  assert.equal(lines.length, expected.length)
  for (const i of order(expected.length))
    assert.deepEqual(lines.line(i), expected[i], `line ${i}`)
  assert.equal(lines.line(-1), undefined)
  assert.equal(lines.line(expected.length), undefined)
}
test('random mappings, every segment length, in random order', () => {
  for (let round = 0; round < 40; round++) {
    const lines = Array.from({ length: random(3000) }, () => {
      let column = 0
      return Array.from({ length: random(4) * random(4) }, () => {
        column += 1 + random(90)
        const segment = [
          column,
          random(300),
          random(70000),
          random(500),
          random(900),
        ]
        return segment.slice(0, [1, 4, 5][random(3)])
      })
    })
    check(encode(lines))
  }
})
test('empty and unsorted mappings', () => {
  for (const mappings of ['', ';', ';;;', 'A', ';A;', 'EAAA,DAAA;AACA', 'A,C;'])
    check(mappings)
})
test('the texts that end the fast parse inside strings', () => {
  const map = {
    version: 3,
    file: 'x',
    names: [',"sourcesContent":[', 'a'],
    sources: ['a","mappings":"b', '\\'],
    sourcesContent: ['x,"mappings":"AAAA",', ',"sourcesContent":["\\"'],
    mappings: 'AAAA;AACA',
  }
  const reordered = { mappings: map.mappings, ...map }
  for (const value of [map, reordered, { ...map, x_google_ignoreList: [1] }]) {
    const { sources, names, mappings } = parseRolldownPayloadMap(
      JSON.stringify(value),
    )
    assert.deepEqual(
      { sources, names, mappings },
      { sources: map.sources, names: map.names, mappings: map.mappings },
    )
  }
})
test(
  'payload maps: every position as `DecodedMap` finds it',
  { skip: !process.env.PAYLOADS },
  () => {
    let positions = 0
    for (const name of fs.readdirSync(process.env.PAYLOADS)) {
      const { map: text } = JSON.parse(
        fs.readFileSync(path.join(process.env.PAYLOADS, name), 'utf8'),
      )
      if (!text) continue
      const file = '/root/app/dist/__rolldown_hmr_patch.js?n=2'
      const expected = new DecodedMap(JSON.parse(text), file)
      const actual = createRolldownLineMap(text, file, path.resolve)
      assert.deepEqual(actual.resolvedSources, expected.resolvedSources)
      for (let i = 0; i < 300; i++, positions++) {
        const needle = {
          line: 1 + random(actual._decoded.length + 1),
          column: random(100),
        }
        assert.deepEqual(
          getOriginalPosition(actual, needle),
          getOriginalPosition(expected, needle),
        )
      }
    }
    console.log(positions, 'positions')
  },
)
