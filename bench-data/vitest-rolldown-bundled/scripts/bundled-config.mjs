// Turns a project's Vite config into one whose `ssr` environment (Vitest's node environment) is bundled
// by Rolldown, with the test files as entries. Externals follow Vitest's defaults: Vitest itself, Node
// builtins and node_modules packages stay external, except Svelte packages (SvelteKit's ssr.noExternal);
// workspace packages are bundled.
import { globSync } from 'node:fs'
import { builtinModules } from 'node:module'
import path from 'node:path'
const builtins = new Set(builtinModules)
export function bundled(base, root) {
  const input = globSync('**/*.{test,spec}.?(c|m)[jt]s?(x)', {
    cwd: root,
    exclude: (f) =>
      f === 'node_modules' ||
      f === '.git' ||
      f === 'dist' ||
      f === '.svelte-kit',
  }).map((f) => path.join(root, f))
  const external = (id, _importer, isResolved) =>
    /^(vitest|@vitest\/)/.test(id) ||
    id.startsWith('node:') ||
    builtins.has(id) ||
    (isResolved &&
      id.includes('/node_modules/') &&
      !/\/node_modules\/(svelte|@sveltejs\/[^/]+)\//.test(id))
  const ssr = ((base.environments ??= {}).ssr ??= {})
  ssr.isBundled = true
  ssr.build = {
    ...ssr.build,
    rolldownOptions: { ...ssr.build?.rolldownOptions, input, external },
  }
  return base
}
