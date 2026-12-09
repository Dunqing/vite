# svelte.dev checkpoint: one full-suite run per side

Vitest: vitest-dev/vitest#12149 head `4e8041b` (5.2.0-beta.1), built here; patched on every side (static-imports for P,
Rolldown module runner for N, guarded trace line), each active only on its side. Vite: `b0fee68` + ssr-chunk-cache diff
(C, C2, V, N), `b0fee68` + `435ab59`'s diff (P). Rolldown: Dunqing/rolldown `feat/dev-module-runner` `1f268ae3`, release
binding, linked into both Vite builds. sveltejs/svelte.dev `7fb7bc77`, template JSON generated. Node 24.22.3, pnpm 12.23.0.

#12149's Vitest runs on Vite `b0fee68` with no changes.

| Side                    | svelte.dev (files / tests)               | repl          | site-kit      |
| ----------------------- | ---------------------------------------- | ------------- | ------------- |
| C                       | 2 failed, 3 passed / 3 failed, 34 passed | 1 / 12 passed | 4 / 51 passed |
| C2                      | same as C                                | same          | same          |
| V (`lazyImports: true`) | same as C                                | same          | same          |
| P                       | same as C                                | same          | same          |
| N                       | same as C                                | same          | same          |

The 3 failing tests (`src/lib/server/renderer.spec.ts`, `vercel.test.ts`) fail on every side; they fail in the
repository at this commit. V and N have no failures beyond classic. Timed: the other 8 files (`timed-files.txt`).

V engages #12149's loader: with `V12149_TRACE=1` the server logged one `fetchModuleGraph` per test file (5 / 1 / 4),
and none under C. `lazyImports` has no CLI mapping, so V uses `vitest.lazy.config.mjs` per project.
