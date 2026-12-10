// Investigation only: per test file, the modules Vitest's runner imported (`--experimental.importDurations.limit=<n>`),
// split into externals and modules Vite transformed, written to IMPORTS_OUT.
import fs from 'node:fs'
export default class I {
  onTestRunEnd(mods) {
    const files = []
    for (const { task: f } of mods) {
      const d = f.importDurations ?? {}
      let ext = 0,
        inl = 0,
        extSelf = 0,
        inlSelf = 0
      for (const k in d)
        d[k].external
          ? (ext++, (extSelf += d[k].selfTime ?? 0))
          : (inl++, (inlSelf += d[k].selfTime ?? 0))
      files.push({
        file: f.filepath,
        external: ext,
        inlined: inl,
        externalSelfMs: extSelf,
        inlinedSelfMs: inlSelf,
      })
    }
    if (process.env.IMPORTS_OUT)
      fs.writeFileSync(process.env.IMPORTS_OUT, JSON.stringify(files))
  }
}
