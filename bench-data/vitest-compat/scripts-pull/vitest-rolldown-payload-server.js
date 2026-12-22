// Inserted into Vitest's node chunk by patch-vitest5-rolldown-module-runner-pull.mjs. /*rmr4*/
// Payload files: the code and the source map of a payload go to the worker in one file, and the RPC
// answer has only its name and the two lengths. The worker opens the file, deletes it and reads the
// code; it reads the map through the open file when a stack trace needs it. So a file has one reader
// and lives for a few milliseconds. RMR_PAYLOAD_FILES=0 turns it off.
const ROLLDOWN_PAYLOAD_PREFIX = 'vitest-rolldown-payloads-'
// a smaller payload fits in one chunk of the process channel, so a file would not save anything
const ROLLDOWN_PAYLOAD_MIN_LENGTH = 64 * 1024
// one directory per main process, `undefined` until the first file, `null` if it cannot be used
let rolldownPayloadDir
let rolldownPayloadCount = 0
function getRolldownPayloadDir({ fs, os, path, crypto }) {
  if (rolldownPayloadDir !== undefined) return rolldownPayloadDir
  // process ids mean something only on this machine and in this process id namespace (a container
  // can share the temporary directory with others)
  let scope = os.hostname()
  try {
    scope += fs.readlinkSync('/proc/self/ns/pid')
  } catch {}
  const prefix = `${ROLLDOWN_PAYLOAD_PREFIX}${crypto.createHash('sha1').update(scope).digest('hex').slice(0, 10)}-`
  try {
    // `mkdtemp`: a unique name, and only this user can read the directory
    const dir = (rolldownPayloadDir = fs.mkdtempSync(
      path.join(os.tmpdir(), `${prefix}${process.pid}-`),
    ))
    process.once('exit', () => {
      try {
        fs.rmSync(dir, { recursive: true, force: true })
      } catch {}
    })
  } catch {
    return (rolldownPayloadDir = null)
  }
  // the directories of main processes that were killed
  fs.readdir(os.tmpdir(), (_, names = []) => {
    for (const name of names) {
      if (!name.startsWith(prefix)) continue
      const pid = Number.parseInt(name.slice(prefix.length))
      try {
        if (pid > 0 && pid !== process.pid) process.kill(pid, 0)
      } catch (error) {
        if (error.code === 'ESRCH')
          fs.rm(
            path.join(os.tmpdir(), name),
            { recursive: true, force: true },
            () => {},
          )
      }
    }
  })
  return rolldownPayloadDir
}
// the payload files of one worker
class RolldownPayloadFiles {
  files = new Set()
  enabled = process.env.RMR_PAYLOAD_FILES !== '0'
  node = {
    fs: process.getBuiltinModule('node:fs'),
    os: process.getBuiltinModule('node:os'),
    path: process.getBuiltinModule('node:path'),
    crypto: process.getBuiltinModule('node:crypto'),
  }
  /** Moves the code and the map of the response to a file, if that works and pays off. */
  send(response) {
    const { code, sourcemap } = response
    if (
      !this.enabled ||
      typeof code !== 'string' ||
      code.length + (sourcemap?.length ?? 0) < ROLLDOWN_PAYLOAD_MIN_LENGTH
    )
      return response
    const { fs, path } = this.node
    const dir = getRolldownPayloadDir(this.node)
    if (!dir) return response
    const file = path.join(dir, String(rolldownPayloadCount++))
    this.files.add(file)
    let fd
    try {
      const codeBytes = Buffer.from(code)
      const mapBytes = Buffer.from(sourcemap ?? '')
      fd = fs.openSync(file, 'wx', 0o600)
      // the worker learns the name after both writes, so it never reads half a file
      fs.writeFileSync(fd, codeBytes)
      fs.writeFileSync(fd, mapBytes)
      fs.closeSync(fd)
      fd = undefined
      const { code: _, sourcemap: __, ...rest } = response
      return {
        ...rest,
        payloadFile: {
          file,
          code: codeBytes.length,
          map: mapBytes.length,
        },
      }
    } catch {
      // no space, no permission, ...: this worker gets its payloads in the answers from now on
      this.enabled = false
      if (fd !== undefined)
        try {
          fs.closeSync(fd)
        } catch {}
      this.remove(file)
      return response
    }
  }
  /** The worker cannot read the files of this process: the payload in the answer, as from now on. */
  read({ file, code, map }) {
    if (!this.files.has(file))
      throw new Error(`[vitest] ${file} is not a payload of this worker`)
    this.enabled = false
    const bytes = this.node.fs.readFileSync(file)
    this.remove(file)
    return {
      code: bytes.toString('utf8', 0, code),
      sourcemap: map ? bytes.toString('utf8', code) : undefined,
    }
  }
  remove(file) {
    this.files.delete(file)
    try {
      this.node.fs.unlinkSync(file)
    } catch {}
  }
  /** The worker stopped or crashed: delete what it did not open. */
  dispose() {
    this.enabled = false
    for (const file of this.files) this.remove(file)
  }
}
