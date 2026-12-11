import fs from 'node:fs'
for (const f of ['a.js', 'ah.js']) {
  let s = fs.readFileSync(f, 'utf8')
  const rep = (a, b) => {
    if (!s.includes(a)) throw new Error(f + ': ' + a)
    s = s.split(a).join(b)
  }
  rep('this.#runningBodies.getStore()', 'undefined')
  rep(
    `    if (!factory && this.externals.has(id)) {
      this.registerModule(id, { exports: this.externals.get(id) });
      return this.loadExports(id);
    }
    if (!factory && this.externalErrors.has(id)) throw this.externalErrors.get(id);
`,
    '',
  )
  rep('!this.externals.has(id)', '!this.keepOnReset(id)')
  s = s.replace(
    /if \(Object\.prototype\.toString\.call\(factory\)[\s\S]*?\n      \} else \{\n(.*)\n      \}/,
    (_, l) => l.trim(),
  )
  s = s.replace(
    /const thisValue = this\.globalThisAsTopLevelThis \? globalThis : undefined;/,
    'const thisValue = undefined;',
  )
  s = s.replace(
    /\/\*\* @type \{RunningBody \| undefined\} \*\/\n\s*let body;/,
    '',
  )
  s = s.replace(/\n\s*if \(body\) body\.done = done;/, '')
  if (f === 'ah.js') {
    s = s.replace(/\s*\/\/ Nothing from the payload[\s\S]*?\n      \},/, '')
    for (const k of [
      'root',
      'outDir',
      'commonJsGlobalsInEsm',
      'globalThisAsTopLevelThis',
    ])
      s = s.replace(new RegExp('\\n\\s*this\\.' + k + ' = [^\\n]*'), '')
    s = s.replace(
      /const relative = nodePath[\s\S]*?join\('\/'\);/,
      'return file;',
    )
    rep('        this.outDir ??= entryResponse.outDir;\n', '')
    s = s.replace(/\/\/ The engine prepares the map[\s\S]*?\n    \}\n/, '')
    rep(
      'await this.evaluatePayload(response.code, filename, response.sourcemap ?? undefined);',
      'await this.evaluatePayload(response.code);',
    )
    s = s.replace(
      /if \(!this\.transport\.resolveDynamicImport\) \{\n.*\n\s*\}/,
      "if (!this.transport.resolveDynamicImport) throw new Error('no resolveDynamicImport');",
    )
  }
  s += '\n  keepOnReset(_id) { return false; }\n'
  fs.writeFileSync(f.replace('.js', '.patched.js'), s)
}
