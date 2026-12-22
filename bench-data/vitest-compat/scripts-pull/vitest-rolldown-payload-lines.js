// Inserted into Vitest's test runner chunk by patch-vitest5-rolldown-module-runner-pull.mjs. /*rmr4*/
// The mappings of a payload's source map, decoded one line at a time. A payload has the code of a whole
// module graph, and a stack trace needs a few of its lines. Each position in `mappings` is relative to
// the one before it, so a line needs the sums of all lines above it: `skim` adds them up without keeping
// a segment. RMR_LINE_MAPS=0 turns this off.
// read once: a stack trace can be formatted while a test has replaced `process`
const ROLLDOWN_LINE_MAPS = process.env.RMR_LINE_MAPS !== '0'
const ROLLDOWN_VLQ = new Int8Array(128)
for (let i = 0; i < 64; i++)
  ROLLDOWN_VLQ[
    'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/'.charCodeAt(
      i,
    )
  ] = i
// how many lines apart the known sums are, a later look-up above the last line starts from them
const ROLLDOWN_LINE_STEP = 512
class RolldownPayloadLines {
  // the sums at the start of a line: [offset in `mappings`, source, source line, source column, name]
  #starts = [[0, 0, 0, 0, 0]]
  #lines = new Map()
  constructor(mappings) {
    this.mappings = mappings
    let length = 1
    for (let i = -1; (i = mappings.indexOf(';', i + 1)) !== -1;) length++
    this.length = length
  }
  /** The segments of a line, as `@jridgewell/sourcemap-codec` decodes them. */
  line(line) {
    if (!(line >= 0 && line < this.length)) return undefined
    let segments = this.#lines.get(line)
    if (!segments) {
      let step = Math.floor(line / ROLLDOWN_LINE_STEP)
      if (step >= this.#starts.length) {
        for (let i = this.#starts.length; i <= step; i++)
          this.#starts.push(this.#skim(this.#starts[i - 1], ROLLDOWN_LINE_STEP))
      }
      segments = this.#decode(
        this.#skim(this.#starts[step], line - step * ROLLDOWN_LINE_STEP),
      )
      this.#lines.set(line, segments)
    }
    return segments
  }
  // the sums `count` lines further
  #skim([offset, source, sourceLine, sourceColumn, name], count) {
    const { mappings } = this
    let i = offset
    let field = 0
    let value = 0
    let shift = 0
    while (count > 0) {
      const char = mappings.charCodeAt(i++)
      if (char === 59 /* ; */) {
        count--
        field = 0
      } else if (char === 44 /* , */) field = 0
      else {
        const digit = ROLLDOWN_VLQ[char]
        value |= (digit & 31) << shift
        if (digit & 32) shift += 5
        else {
          const delta = value & 1 ? -(value >>> 1) : value >>> 1
          if (field === 1) source += delta
          else if (field === 2) sourceLine += delta
          else if (field === 3) sourceColumn += delta
          else if (field === 4) name += delta
          field++
          value = shift = 0
        }
      }
    }
    return [i, source, sourceLine, sourceColumn, name]
  }
  #decode([offset, ...sums]) {
    const { mappings } = this
    let end = mappings.indexOf(';', offset)
    if (end === -1) end = mappings.length
    const segments = []
    let sorted = true
    let column = 0
    for (let i = offset; i < end;) {
      const segment = []
      let value = 0
      let shift = 0
      for (; i < end; i++) {
        const char = mappings.charCodeAt(i)
        if (char === 44 /* , */) break
        const digit = ROLLDOWN_VLQ[char]
        value |= (digit & 31) << shift
        if (digit & 32) shift += 5
        else {
          const delta = value & 1 ? -(value >>> 1) : value >>> 1
          const field = segment.length
          if (field === 0) {
            if (delta < 0) sorted = false
            segment.push((column += delta))
          } else segment.push((sums[field - 1] += delta))
          value = shift = 0
        }
      }
      i++
      if (segment.length) segments.push(segment)
    }
    if (!sorted) segments.sort((a, b) => a[0] - b[0])
    return segments
  }
}
/** The map without its `sourcesContent`, which can be most of it and which no look-up reads. */
function parseRolldownPayloadMap(text) {
  // Quotes in a JSON string are escaped, so these texts are keys of the map. Rolldown writes the
  // sources' content before the mappings; for any other order `JSON.parse` reads the whole map.
  const content = text.indexOf(',"sourcesContent":[')
  const mappings = text.lastIndexOf(',"mappings":"')
  if (content !== -1 && content < mappings)
    try {
      const { sources, names, sourceRoot } = JSON.parse(
        `${text.slice(0, content)}}`,
      )
      if (sources) {
        const start = mappings + ',"mappings":"'.length
        return {
          sources,
          names,
          sourceRoot,
          mappings: text.slice(start, text.indexOf('"', start)),
        }
      }
    } catch {}
  return JSON.parse(text)
}
/** The shape of `DecodedMap` that Vite's stack trace interceptor reads. */
function createRolldownLineMap(text, file, resolve) {
  const {
    sources = [],
    names = [],
    sourceRoot,
    mappings,
  } = parseRolldownPayloadMap(text)
  const lines = new RolldownPayloadLines(mappings)
  return {
    version: 3,
    file,
    url: file,
    names,
    sources,
    sourceRoot,
    map: { version: 3, sources, names },
    resolvedSources: sources.map((source) => resolve(file, '..', source || '')),
    // `trace-mapping` reads the length and one line
    _decoded: new Proxy([], {
      get: (target, key) =>
        key === 'length'
          ? lines.length
          : typeof key === 'string' && /^\d+$/.test(key)
            ? lines.line(+key)
            : target[key],
    }),
    _decodedMemo: { lastKey: -1, lastNeedle: -1, lastIndex: -1 },
  }
}
