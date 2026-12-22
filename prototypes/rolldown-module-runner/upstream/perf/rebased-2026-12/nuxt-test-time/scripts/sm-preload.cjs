// Time spent mapping stack positions in Vite's interceptor, per fork (needs the timed module-runner.js). SM_DIR = output.
if (
  process.env.SM_DIR &&
  process.send &&
  String(process.argv[1]).endsWith('forks.js')
) {
  const T = (globalThis.__SM_TIMES = { in: false, n: 0, ms: 0, big: [] })
  let file
  process.on('message', (m) => {
    if (m?.type === 'run' || m?.type === 'collect')
      file = m.context.files.map((f) => f.filepath).join()
    if (m?.type === 'stop')
      require('node:fs').writeFileSync(
        `${process.env.SM_DIR}/${process.pid}.json`,
        JSON.stringify({ file, n: T.n, ms: T.ms, big: T.big }),
      )
  })
}
