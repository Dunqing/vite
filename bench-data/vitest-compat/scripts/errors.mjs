// errors.mjs <N.json> [files...]: first failure per failing test (or the file error), trimmed
import fs from 'node:fs'
const [f, ...only] = process.argv.slice(2)
const j = JSON.parse(fs.readFileSync(f, 'utf8'))
for (const r of j.testResults) {
  if (r.status !== 'failed') continue
  if (only.length && !only.some((o) => r.name.endsWith(o))) continue
  console.log(`### ${r.name.replace(/.*\/test\/unit\//, '')}`)
  if (r.message)
    console.log(
      '  FILE:',
      r.message.split('\n').slice(0, 8).join('\n    ').slice(0, 900),
    )
  for (const a of r.assertionResults.filter((a) => a.status === 'failed'))
    console.log(
      `  - ${a.fullName}: ${a.failureMessages[0]
        .split('\n')
        .filter((l) => !l.includes('/dist/chunks/'))
        .slice(0, 4)
        .join(' ⏎ ')
        .slice(0, 400)}`,
    )
}
