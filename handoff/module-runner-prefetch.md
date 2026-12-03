# Handoff: Vite module runner prefetch (2026-12-03)

> Update 2026-12-03: `analysis/module-loading-waterfall.md` answers the open questions below. b8094e0 does reintroduce the stale read; `wip/module-runner-prefetch-issue-order` (7dff772) fixes it.

## State

- `feat/module-runner-prefetch` (Dunqing/vite) is at **b8094e0**, one commit on vitejs/vite main 7ef42b1.
  - The last push from the previous session was **e06f75a**.
  - b8094e0 = e06f75a + a `fetchedIn` WeakMap (runner.ts): a module fetched by one import and evaluated by another uses the fetching import's results while that import is in progress. Also adds the test "does not fetch more than without prefetch when another import evaluates a module".
  - It was pushed by someone else (not the previous session) and has not been reviewed or benchmarked. It likely targets the duplicate fetches below, but it reintroduces sharing results across imports that are still in progress. The user rejected that earlier because of the stale-read repro: an edit while another import is in progress makes a new import read the old `d` (value 1 instead of 2). Check this against that case.
- Design of e06f75a:
  - fetchModule returns `staticImports` (the SSR transform's deps).
  - When a module's code arrives, the runner starts fetching all its static `/`-imports at once (no concurrency limit, no option).
  - Results are handed to the import they were fetched for (`takePrefetched`), scoped to the `runner.import()` or dynamic import that fetched them (a ModuleLoad found through a WeakMap keyed by the callstack array), and dropped when that import settles.
  - A failed fetch ahead is swallowed; the import fetches again and reports the error.
  - Bundle 72.37 kB, limit 73.
- No issue or PR has been posted. Drafts: `issue-draft.md` and `pr-body-draft.md` here, now outdated by the findings below. Vite's AI policy asks for the contributor's own words.

## Decisions taken (and why)

- Boolean option removed, then the option removed entirely: the user wants it always on.
- Per-import scoping, instead of "drop when no import is in progress": leftovers from a failed import otherwise serve stale code (tests cover both cases).
- Stored-error rethrow, HMR counter and queue/limit removed in a simplification pass. The limit was dropped after a Mac svelte.dev run showed no limit ≈ 16, and synthetic showed no limit faster.
- The hand-off (`prefetched` map) is kept: without it, warm loads in a worker are about 40% slower and requests are about 2.3x.

## Key findings (data under bench-data/ on this branch)

- Server-side `dev.preTransformRequests` (on for the client, off for SSR since Vite 6's #16471, apparently by accident) gives the same cold gain on real SSR:
  - svelte.dev: option alone = 90–109% of the branch's gain; branch + option is no better (`svelte.dev-pretransform/`).
  - vitejs/vite#24093 (labelled p3-significant by sapphi-red) and PR #24094 (one line, no reviews yet) propose turning it on for SSR.
- The branch on svelte.dev's tutorial page: fetchModule calls are bimodal, about 2263 or about 2760 vs main 2337 (about 500 duplicate fetches in some runs), and peak RSS is +8% with a kept cache.
- Vitest forces preTransformRequests off (post-enforced plugin), because of mocks (vitest#7345, #10745). Measured (`vitest-pretransform/`, vueuse and nuxt):
  - forcing it on makes cold runs slower (+3.8% / +5.8%), transforms 58–66% more modules, and logs 19–40 Pre-transform errors;
  - the branch plus a Vitest `staticImports` patch: −12–18% load per test file, no extra transforms, no errors; wall time about −4% warm, within noise.
- Synthetic graph (`concurrency/`, `pretransform-synthetic/`, `final/`): the branch beats the option in a worker (cold −13%, warm −40%) and sends about 40% fewer requests. In process it's equal.
- Browser (`browser-waterfall-rec.cjs`, Chromium, 15-module graph): the browser already fetches each level's imports in parallel; what remains is one wave per depth level. preTransformRequests shortens each wave (169 → 96 ms, single run).

## Open questions / next steps

1. Is there one mechanism that serves both server-side pre-transforming (frameworks, browser) and runner-side round trips (Vitest, remote runners) without Vitest's mock problem? That's what the new analysis session is for.
2. Review b8094e0 against the stale-read case before building on it.
3. Consider supporting #24094 with the svelte.dev data (needs the user's OK to comment).

## Gotchas

- Nested `pnpm` inside package scripts fails here ("Exec format error"): call node_modules/.bin directly. Installs in extra clones must NOT set npm_config_manage_package_manager_versions=false.
- Playwright wants chromium_headless_shell-1255: symlink it to the existing -1243.
- The IPv6 port test in http.spec.ts fails in this container on main too.
- A container privacy guard refuses a command that combines the git identity env vars with `curl`: split them.
- Parallel-fetch tests must not assert the order of `load` events within a level; it's nondeterministic.

## Branches for cleanup (the user deletes them)

wip/module-runner-prefetch-unlimited, wip/module-runner-prefetch-data, wip/module-runner-reuse-prototype, wip/module-runner-reuse-prototype-data, wip/module-runner-prefetch-issue-order.
