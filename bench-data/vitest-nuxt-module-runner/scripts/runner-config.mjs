// Turns a project's Vite config into one whose `ssr` environment (Vitest's node environment) is a
// Rolldown dev engine in module runner mode (experimental.devMode.moduleRunner). The entry imports every
// test file with `import()`, so each test file is a lazy boundary that `ModuleRunner.import()` fetches as
// one payload. Externals follow Vitest's defaults: Vitest itself, Node builtins and node_modules packages
// stay external, except Svelte packages (SvelteKit's ssr.noExternal); workspace packages are bundled.
import { globSync, writeFileSync } from 'node:fs'
import { builtinModules } from 'node:module'
import path from 'node:path'
const builtins = new Set(builtinModules)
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
      !/\/node_modules\/(svelte|@sveltejs\/[^/]+)\//.test(id))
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
