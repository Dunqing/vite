// CPU profile of a Vitest fork: started at preload, written when the pool asks the worker to stop.
// CPU_DIR = output directory, CPU_NAME = file prefix, CPU_INT = sampling interval in µs.
if (
  process.env.CPU_DIR &&
  process.send &&
  String(process.argv[1]).endsWith('forks.js')
) {
  const { Session } = require('node:inspector')
  const fs = require('node:fs')
  const { CPU_DIR, CPU_NAME = 'w', CPU_INT = 200 } = process.env
  const s = new Session()
  s.connect()
  s.post('Profiler.enable')
  s.post('Profiler.setSamplingInterval', { interval: +CPU_INT })
  s.post('Profiler.start')
  let done = false
  const write = fs.writeFileSync
  const stop = () => {
    if (done) return
    done = true
    s.post('Profiler.stop', (e, r) =>
      write(
        `${CPU_DIR}/${CPU_NAME}-${process.pid}.cpuprofile`,
        JSON.stringify(r.profile),
      ),
    )
  }
  process.on('message', (m) => m?.type === 'stop' && stop())
  process.on('SIGTERM', stop)
}
