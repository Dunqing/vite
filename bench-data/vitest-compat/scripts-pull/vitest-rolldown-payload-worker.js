// Inserted into Vitest's test runner chunk by patch-vitest5-rolldown-module-runner-pull.mjs. /*rmr4*/
// The worker side of vitest-rolldown-payload-server.js.
// `node:fs` and `Buffer` before a test can replace them
const { Buffer: RolldownBuffer } = process.getBuiltinModule('node:buffer')
const {
  openSync: rolldownOpen,
  readSync: rolldownRead,
  closeSync: rolldownClose,
  unlinkSync: rolldownUnlink,
} = process.getBuiltinModule('node:fs')
// a runner keeps one open file per large payload: past this many, maps are read right away
const ROLLDOWN_MAX_OPEN_PAYLOADS = 32
let rolldownOpenPayloads = 0
function readRolldownPayload(fd, length, position) {
  const bytes = RolldownBuffer.allocUnsafe(length)
  let done = 0
  while (done < length) {
    const read = rolldownRead(fd, bytes, done, length - done, position + done)
    if (!read) throw new Error('unexpected end of the payload file')
    done += read
  }
  return bytes.toString('utf8')
}
/** The source map of a payload, read when it is needed. */
class RolldownPayloadMap {
  #text
  #file
  constructor(text, file) {
    this.#text = text
    this.#file = file
    if (file && ++rolldownOpenPayloads > ROLLDOWN_MAX_OPEN_PAYLOADS) this.text
  }
  /** The map as JSON; `null` if it is gone (a test closed the file). */
  get text() {
    if (this.#file) {
      const { fd, length, position } = this.#file
      try {
        this.#text = readRolldownPayload(fd, length, position)
      } catch {
        this.#text = null
      }
      this.release()
    }
    return this.#text
  }
  // the map with its mappings decoded by line, see vitest-rolldown-payload-lines.js
  #lines
  lines(file, resolve) {
    if (this.#lines === undefined) {
      const { text } = this
      try {
        this.#lines = text ? createRolldownLineMap(text, file, resolve) : null
      } catch {
        this.#lines = null
      }
      // the rest of the map (the sources' content) is not needed any more
      if (this.#lines) this.#text = null
    }
    return this.#lines
  }
  release() {
    if (!this.#file) return
    const { fd } = this.#file
    this.#file = undefined
    rolldownOpenPayloads--
    try {
      rolldownClose(fd)
    } catch {}
  }
}
/** The maps of a runner's payloads by file name. A map that leaves closes its file. */
class RolldownPayloadMaps extends Map {
  set(file, map) {
    if (this.get(file) !== map) this.get(file)?.release()
    return super.set(
      file,
      typeof map === 'string' ? new RolldownPayloadMap(map) : map,
    )
  }
  delete(file) {
    this.get(file)?.release()
    return super.delete(file)
  }
  clear() {
    for (const map of this.values()) map.release()
    super.clear()
  }
}
/** The answer of the server with its code, and a map that is not read yet. */
async function openRolldownPayload(response, readFromServer) {
  const payload = response?.payloadFile
  if (!payload) return response
  const { payloadFile: _, ...rest } = response
  let fd
  try {
    fd = rolldownOpen(payload.file, 'r')
    const code = readRolldownPayload(fd, payload.code, 0)
    try {
      rolldownUnlink(payload.file)
    } catch {} // the server deletes it when this worker stops
    if (payload.map)
      return {
        ...rest,
        code,
        sourcemap: new RolldownPayloadMap(undefined, {
          fd,
          length: payload.map,
          position: payload.code,
        }),
      }
    rolldownClose(fd)
    return { ...rest, code }
  } catch {
    // the worker does not see the disk of the server
    if (fd !== undefined)
      try {
        rolldownClose(fd)
      } catch {}
    return { ...rest, ...(await readFromServer(payload)) }
  }
}
