// Turns a project's Vite config into one whose `ssr` environment (Vitest's node environment) is a
// Rolldown dev engine in module runner mode (experimental.devMode.moduleRunner). The entry imports every
// test file with `import()`, so each test file is a lazy boundary that `ModuleRunner.import()` fetches as
// one payload. Externals follow Vitest's classic rules (`vitestExternal`, from Vitest's `shouldExternalize`):
// the project's `deps.moduleDirectories`, `server.deps.inline/external` and Vite's `noExternal`/`external`.
// The entry also imports the relative `vi.importActual` / `vi.importMock` targets of the test files.
// (scripts-pull copy; ../scripts/runner-config.mjs kept a fixed "resolved path in node_modules" rule.)
import { globSync, readFileSync, writeFileSync } from 'node:fs'
import { builtinModules } from 'node:module'
import { createRequire } from 'node:module'
import path from 'node:path'
// magic-string from the suite's pnpm store (RUNNER_MAGIC_STRING: its package.json), so the suite's install stays as it is
const MagicString = createRequire(
  process.env.RUNNER_MAGIC_STRING ??
    '/home/user/w/vitest/node_modules/.pnpm/magic-string@0.30.21/node_modules/magic-string/package.json',
)('magic-string')
// From bench-data/vitest-rolldown-module-runner/scripts/runner-config.mjs (c86d3cf9c): the ssr-env plugins.
const builtins = new Set(builtinModules)
const relative = /^\.\.?(\/|$)/
const mockMethods = new Set(['mock', 'doMock', 'unmock', 'doUnmock', 'importActual', 'importMock'])
// The path literals of `vi.mock('./x')` and friends (`vitest.mock` too), in an ESTree program.
function mockPathLiterals(program, code) {
  const found = []
  const walk = (node) => {
    if (Array.isArray(node)) return node.forEach(walk)
    if (!node || typeof node.type !== 'string') return
    if (node.type === 'CallExpression') {
      const callee = node.callee
      const arg = node.arguments[0]
      if (
        callee.type === 'MemberExpression' &&
        !callee.computed &&
        callee.object.type === 'Identifier' &&
        (callee.object.name === 'vi' || callee.object.name === 'vitest') &&
        mockMethods.has(callee.property.name) &&
        arg?.type === 'Literal' &&
        typeof arg.value === 'string' &&
        /^['"]/.test(code.slice(arg.start, arg.end))
      )
        found.push(arg)
    }
    for (const key in node) {
      if (key !== 'type' && key !== 'start' && key !== 'end' && typeof node[key] === 'object') walk(node[key])
    }
  }
  walk(program)
  return found
}
// The relative `vi.importActual('./x')` / `vi.importMock('./x')` targets of a test file, as
// absolute paths: they go into the entry too, so that a module the test reaches only through them
// (and `import type`) is in the module graph. A cheap text scan: a false match only adds an entry
// import, and one that nothing resolves is left to the runtime.
const importActualCall =
  /\b(?:vi|vitest)\s*\.\s*(?:importActual|importMock)\s*(?:<[^>()]*(?:\([^()]*\)[^>()]*)*>)?\s*\(\s*(['"])(\.\.?\/[^'"\n]+)\1/g
function importActualTargets(file) {
  let code
  try {
    code = readFileSync(file, 'utf8')
  } catch {
    return []
  }
  if (!code.includes('import')) return []
  return [...code.matchAll(importActualCall)].map((m) => path.resolve(path.dirname(file), m[2]))
}
// Plugins for the ssr environment's Rolldown dev engine.
const plugins = [
  {
    // Vitest takes the importer of `vi.mock` from an unmapped stack frame, which inside a payload is
    // the payload file. Make relative paths absolute so the importer no longer matters. Only calls
    // are rewritten (from the AST), not the same text inside a string or a comment.
    name: 'vitest-rolldown:absolute-mock-paths',
    applyToEnvironment: (env) => env.name === 'ssr',
    async transform(code, id) {
      if (!code.includes('vi') || id.includes('/node_modules/')) return
      let s
      for (const literal of mockPathLiterals(this.parse(code), code)) {
        const spec = literal.value
        if (!relative.test(spec)) continue
        const resolved = await this.resolve(spec, id)
        if (!resolved || !path.isAbsolute(resolved.id)) continue
        ;(s ??= new MagicString(code)).overwrite(
          literal.start,
          literal.end,
          JSON.stringify(resolved.id),
        )
      }
      if (s) return { code: s.toString(), map: s.generateMap({ hires: true }) }
    },
  },
  {
    // Vite's resolver throws for a package import (`#x`) that is missing from the package's
    // "imports", instead of returning null, so the last resort below never sees it. Ask the other
    // resolvers here and leave such an import to the runtime too: it fails only if it runs
    // unmocked (a module only its mock replaces, like nuxt's `#build/*`).
    name: 'vitest-rolldown:throwing-package-imports-to-runtime',
    enforce: 'pre',
    applyToEnvironment: (env) => env.name === 'ssr',
    async resolveId(id, importer, options) {
      if (!importer || id[0] !== '#') return
      try {
        const resolved = await this.resolve(id, importer, {
          skipSelf: true,
          kind: options?.kind,
          isEntry: options?.isEntry,
          attributes: options?.attributes,
          custom: options?.custom,
        })
        if (resolved) return resolved
      } catch (error) {
        // Only "not in the package's imports"; a broken mapping or a plugin error still fails the
        // build. Rolldown wraps an error thrown in `this.resolve`: the resolver's is the cause.
        const cause = error?.cause ?? error
        if (
          cause?.code !== 'ERR_PACKAGE_IMPORT_NOT_DEFINED' &&
          !/^Missing "#[^"]*" specifier in "[^"]*" package/.test(
            String(cause?.message),
          )
        )
          throw error
      }
      return { id, external: true }
    },
  },
  {
    // Last resort: an import that nothing resolves is left to the runtime, so a test can mock a module
    // that does not exist (a virtual module of the app). Rolldown's ModuleRunner throws the load error
    // only if the module runs unmocked.
    name: 'vitest-rolldown:unresolved-to-runtime',
    enforce: 'post',
    applyToEnvironment: (env) => env.name === 'ssr',
    resolveId(id, importer) {
      if (!importer || id.startsWith('\0')) return
      if (relative.test(id))
        return {
          id: path.resolve(path.dirname(importer), id),
          external: true,
        }
      return { id, external: true }
    },
  },
]
// Vitest's classic externalization (vitest packages/vitest/src/node/resolver.ts `shouldExternalize`,
// plugins/testConfig.ts), synchronous: for a resolved id, whether Node loads it as it is.
function vitestExternal(base) {
  const test = base.test ?? {}
  const list = (v) => (v == null ? [] : Array.isArray(v) ? v : [v])
  const dirs = [
    ...new Set([
      ...list(test.deps?.moduleDirectories).map((d) => {
        if (d[0] !== '/') d = `/${d}`
        return d.endsWith('/') ? d : `${d}/`
      }),
      '/node_modules/',
    ]),
  ]
  const escape = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
  const wildcard = (dep) =>
    typeof dep === 'string' && dep.includes('*')
      ? new RegExp(
          `(${dirs.map(escape).join('|')})${escape(dep).replaceAll('\\*', '[\\w/.-]+')}`,
        )
      : dep
  const resolves = [
    base.resolve,
    ...Object.values(base.environments ?? {}).map((e) => e?.resolve),
  ].filter(Boolean)
  const inline =
    test.server?.deps?.inline === true || resolves.some((r) => r.noExternal === true)
      ? true
      : [
          ...list(test.server?.deps?.inline),
          ...resolves.flatMap((r) => list(r.noExternal)),
        ].map(wildcard)
  const external = [
    ...list(test.server?.deps?.external),
    ...resolves.flatMap((r) => (r.external === true ? [] : list(r.external))),
  ].map(wildcard)
  const match = (id, patterns) =>
    patterns === true ||
    patterns.some((p) =>
      typeof p === 'string'
        ? dirs.some((d) => id.includes(path.join(d, p)))
        : p.test(id),
    )
  const defaultInline = [
    /virtual:/,
    /\.[mc]?ts$/,
    /[?&](init|raw|url|inline)\b/,
    /\.(png|jpe?g|gif|svg|ico|webp|avif|mp4|webm|ogg|mp3|wav|flac|aac|woff2?|eot|ttf|otf|webmanifest|pdf|txt)(\?|$)/,
    /^(?!.*node_modules).*\.mjs$/,
    /^(?!.*node_modules).*\.cjs\.js$/,
    /vite\w*\/dist\/client\/env.mjs/,
  ]
  const depsExternal = [/\/node_modules\/.*\.cjs\.js$/, /\/node_modules\/.*\.mjs$/]
  const scopeTypes = new Map()
  const scopeType = (dir) => {
    if (scopeTypes.has(dir)) return scopeTypes.get(dir)
    let type
    try {
      type = JSON.parse(readFileSync(path.join(dir, 'package.json'), 'utf8')).type ?? 'commonjs'
    } catch {
      const parent = path.dirname(dir)
      type = parent === dir ? 'commonjs' : scopeType(parent)
    }
    scopeTypes.set(dir, type)
    return type
  }
  const isValidNodeImport = (id) => {
    id = id.replace(/[?#].*$/, '')
    const ext = path.extname(id)
    if (['.mjs', '.cjs', '.node', '.wasm'].includes(ext)) return true
    if (ext !== '.js') return false
    if (scopeType(path.dirname(id)) === 'module') return true
    if (/\.(?:\w+-)?esm?(?:-\w+)?\.js$|\/esm?\//.test(id)) return false
    try {
      // es-module-lexer in Vitest; a line that starts with import/export here
      return !/^\s*(?:import\s*[\w{*'"]|export\s)/m.test(readFileSync(id, 'utf8'))
    } catch {
      return false
    }
  }
  return (id) => {
    if (match(id, inline)) return false
    if (match(id, external)) return true
    if (match(id, defaultInline)) return false
    if (match(id, depsExternal)) return true
    return dirs.some((d) => id.includes(d)) && isValidNodeImport(id)
  }
}
// `include`: the project's test globs (default: every test file under root)
// `setupFiles`: absolute paths of setup files, which run through the same runner and so need to be entries too
export function runner(base, root, include, setupFiles = []) {
  // test files, and the __mocks__ files a `vi.mock` redirect imports
  const tests = globSync(
    [
      ...(include ?? ['**/*.{test,spec}.?(c|m)[jt]s?(x)']),
      '**/__mocks__/**/*.?(c|m)[jt]s?(x)',
    ],
    {
      cwd: root,
      exclude: (f) =>
        f === 'node_modules' ||
        f === '.git' ||
        f === 'dist' ||
        f === '.svelte-kit' ||
        f === '.nuxt' ||
        f === 'fixtures',
    },
  )
    .map((f) => path.join(root, f))
    .concat(setupFiles)
  const entry = path.join(root, '.vitest-rolldown-entry.js')
  const targets = [...new Set(tests.flatMap(importActualTargets))].filter(
    (t) => !tests.includes(t),
  )
  writeFileSync(
    entry,
    [...tests, ...targets].map((t) => `import(${JSON.stringify(t)});`).join('\n') + '\n',
  )
  const shouldExternalize = vitestExternal(base)
  const external = (id, _importer, isResolved) =>
    /^(vitest|@vitest\/)/.test(id) ||
    id.startsWith('node:') ||
    builtins.has(id) ||
    (isResolved && path.isAbsolute(id) && shouldExternalize(id))
  base.plugins = [...(base.plugins ?? []), ...plugins]
  const ssr = ((base.environments ??= {}).ssr ??= {})
  ssr.isBundled = true
  const ro = ssr.build?.rolldownOptions ?? {}
  ssr.build = {
    ...ssr.build,
    rolldownOptions: {
      ...ro,
      input: entry,
      external,
      experimental: {
        ...ro.experimental,
        devMode: {
          lazy: true,
          moduleRunner: true,
          lazyEvaluation: process.env.ROLLDOWN_LAZY_EVALUATION === '1',
        },
      },
    },
  }
  return base
}
