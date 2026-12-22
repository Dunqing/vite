import fs from 'node:fs'
/** `<file>:<line>:<column>` of the code after a marker comment in a source file. */
export function where(file: string, marker: string): string {
  const lines = fs.readFileSync(file, 'utf8').split('\n')
  const line = lines.findIndex((text) => text.includes(`/*${marker}*/`))
  const start = lines[line].indexOf(`/*${marker}*/`) + marker.length + 4
  const column = start + lines[line].slice(start).search(/\S/)
  return `${file}:${line + 1}:${column + 1}`
}
