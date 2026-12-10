// Turns a project's Vite config into one whose `ssr` environment (Vitest's node environment) is a
// Rolldown dev engine in module runner mode (experimental.devMode.moduleRunner). The entry imports every
// test file with `import()`, so each test file is a lazy boundary that `ModuleRunner.import()` fetches as
// one payload. Externals follow Vitest's defaults: Vitest itself, Node builtins and node_modules packages
// stay external, except Svelte packages (SvelteKit's ssr.noExternal); workspace packages are bundled.
import { globSync, writeFileSync } from 'node:fs'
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
// `vi.mock('./x')` and friends with a string literal path
const mockCall =
  /\b(?:vi|vitest)\s*\.\s*(?:mock|doMock|unmock|doUnmock|importActual|importMock)\s*(?:<[^>()]*(?:\([^()]*\)[^>()]*)*>)?\s*\(\s*(['"])([^'"\n]+)\1/g
// Plugins for the ssr environment's Rolldown dev engine.
const plugins = [
  {
    // Vitest takes the importer of `vi.mock` from an unmapped stack frame, which inside a payload is
    // the payload file. Make relative paths absolute so the importer no longer matters.
    name: 'vitest-rolldown:absolute-mock-paths',
    applyToEnvironment: (env) => env.name === 'ssr',
    async transform(code, id) {
      if (!code.includes('vi') || id.includes('/node_modules/')) return
      let s
      for (const m of code.matchAll(mockCall)) {
        const spec = m[2]
        if (!relative.test(spec)) continue
        const resolved = await this.resolve(spec, id)
        if (!resolved || !path.isAbsolute(resolved.id)) continue
        // the literal with its quotes
        const end = m.index + m[0].length
        ;(s ??= new MagicString(code)).overwrite(
          end - spec.length - 2,
          end,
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
  writeFileSync(
    entry,
    tests.map((t) => `import(${JSON.stringify(t)});`).join('\n') + '\n',
  )
  const external = (id, _importer, isResolved) =>
    /^(vitest|@vitest\/)/.test(id) ||
    id.startsWith('node:') ||
    builtins.has(id) ||
    (isResolved &&
      id.includes('/node_modules/') &&
      // like Vitest's classic externalization: only files Node can load as they are (no .ts,
      // assets or queries, which Vitest inlines)
      /\.(m?js|cjs|node|wasm)$/.test(id) &&
      !/\/node_modules\/(svelte|@sveltejs\/[^/]+)\//.test(id))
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
