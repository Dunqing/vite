# Worker briefs (the coordinator fills in its own session id when it starts each worker)

## Worker 1: 🛠️ rolldown module runner: unresolved mocks

Source: Dunqing/rolldown. (Brief: see the coordinator's message, the same text as below.)

You are a worker for the coordinator session that started you (its id is in your first message). Follow ~/.agents/AGENTS.md (attach Dunqing/dotfiles first, as your CLAUDE.md says). The user's approvals and scope changes reach you relayed from that coordinator, quoting the user.

Goal: fix two gaps in Rolldown's prototype module runner for Vitest.

1. A mocked module that does not resolve: the Vitest-side config gets a last-resort resolveId that returns `{ id: specifier, external: true }`. The runner records a failed loadExternal (`externalErrors`) and throws it only when the module runs unmocked.
2. The vi.mock importer: a Vitest-side transform resolves string-literal vi.mock/doMock/unmock/doUnmock/importActual/importMock paths with this.resolve and rewrites them to absolute paths, with magic-string.

State: patches 0001–0004, apply steps and wip-unresolved-externals.diff (my unfinished fix-1 change) are in Dunqing/vite wip/module-runner-reuse-prototype-data, prototypes/rolldown-module-runner/. The harness, Vitest integration and mock fixture are in bench-data/vitest-rolldown-module-runner/.

Steps:

- Create branch feat/dev-module-runner at rolldown cabdc773, apply the patches and the diff, finish fix 1 with a test.
- Gate: dev tests, cargo integration `hmr lazy dev_mode` with RUST_BACKTRACE=0, clippy, fmt, lint, tsc check. Run `pnpm run build-node` and `oxnode build-binding.ts` directly; `just` fails to launch pnpm here.
- Push the branch to Dunqing/rolldown.
- Rebuild the svelte.dev harness and do fix 2 plus the externalErrors handling in vitest-rolldown-runner.js. Add 3 fixture tests (unresolvable mocked module, unmocked missing import still fails, helper-file relative vi.doMock). Results must match classic. Re-check svelte.dev under N.
- Push to the wip branch.

Constraints: no PRs, issues or comments; don't touch feat/module-runner-prefetch; the wip branch is append-only; commit as Dunqing <dengqing0821@gmail.com>; don't touch bench-data/vitest-nuxt-module-runner/.

report to the coordinator that started you: SHAs, gate, fixture classic vs N, svelte.dev under N, open items.

## Worker 2: 🛠️ vite nuxt mock benchmark

Source: Dunqing/vite (branch wip/module-runner-reuse-prototype-data).

You are a worker for the coordinator session that started you (its id is in your first message). Follow ~/.agents/AGENTS.md (attach Dunqing/dotfiles first). The user's approvals reach you relayed from that coordinator, quoting the user.

Goal: benchmark Vitest with Rolldown's module runner on a mock-heavy suite: nuxt/nuxt 5616c735, `unit` project (node environment, 79 files using vi.mock, Vitest 5.1.2). Compare classic (C), classic again (C2, A/A), runner prefetch (P), and the Rolldown module runner (N).

Setup: as in bench-data/vitest-pretransform/README.md. Prepare the nuxt fixtures one at a time; preparing them in parallel ran out of memory.

Port the Vitest 4.1.8 patches to 5.1.2:

- the module-runner integration in bench-data/vitest-rolldown-module-runner (scripts/patch-vitest4-rolldown-module-runner.mjs and vitest-rolldown-runner.js);
- static-imports (a 5.1 version exists in bench-data/vitest-pretransform).

Builds:

- Rolldown: feat/dev-module-runner from Dunqing/rolldown (worker 1 pushes it), or cabdc773 plus the patches in prototypes/rolldown-module-runner/. Release binding.
- Vite: Dunqing/vite b0fee68 + bench-data/vitest-rolldown-bundled/vite-b0fee68-ssr-chunk-cache.diff, with its rolldown dependency linked to that Rolldown build.
- P side: b0fee68 + 435ab59's diff.

Order: first get C green and N running. List which test files fail under N and why. Expect unresolved mocked virtual modules until worker 1's fix lands; the coordinator relays it. Then run warm-up plus 5 rotated rounds (scripts/rounds-bundled.sh pattern).

Output: write only under bench-data/vitest-nuxt-module-runner/ on the wip branch (pull --rebase, push as you go).

Constraints: as worker 1.

report to the coordinator that started you: table, per-round A/A, test results per side, failures under N with causes.
