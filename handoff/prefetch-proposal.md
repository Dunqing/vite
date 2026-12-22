# Handoff: Vite dev loading — pre-transform (#24094) and module runner prefetch

Written 2026-12-09 by the coordinator session that ran the benchmarks (session_018ogydbRik5CKX1dSrKj4s7), updated the same day by its successor (session_018ogydarkrXaFvQ7yVdEoPN, now idle). Start the next coordinator from the claude.ai app, not from another session: session_018ogydarkrXaFvQ7yVdEoPN sat at session depth 8 of 8 and could not start workers. Analysis: `analysis/module-loading-waterfall.md` and `analysis/vitest-12149-overlap.md` on this branch. History is in those files and the bench-data READMEs; this file only carries state and next steps.

## Landed state

- `Dunqing/vite` `feat/module-runner-prefetch` = **435ab59** (one commit on vite main 7ef42b1, author/committer Dunqing). Same SHA on `wip/module-runner-prefetch-final`. Contents: runner fetches `staticImports` ahead of evaluation, at most 64 in flight (queued ones start at once when evaluation reaches them); stale-read fix; runner sends `prefetch: true` and the environment then skips `dev.preTransformRequests`; module-runner bundle limit 73 → 74 kB.
- Verification on 435ab59: build + type check, 14 prefetch specs, runtime tests (113), unit tests and SSR/module-runner playgrounds (one IPv6 `http.spec` failure also fails on main in the cloud container).
- Confirmation runs of 435ab59 (in the analysis doc, §5): tanstack.com 0.81 / 0.79 of main, vinext template 0.70 (no lost requests), pre-transform set explicitly changes nothing; svelte.dev 0.87 per-round median vs 0.74 for the build without the limit (limit's cost not established, no A/A side).

## Communication (user's own messages; nothing was posted by agents)

- The user messaged the Vite team on Discord about #24094 (ask: why `dev.preTransformRequests` is off for server environments; 5 of 7 apps 17–32% faster first page request, up to +10% peak memory).
- Then a Discord message about prefetch, linking the full artifact and the branch, ending "Does this direction look right? If so, I'll open an issue with the details." A Vitest variant was also drafted (Vitest-first, mocks respected, 6-line Vitest passthrough). Awaiting the team's answer.
- A Vitest maintainer pointed to vitest-dev/vitest#12149 (sheremet-va, draft, "work in progress"): opt-in `experimental.lazyImports`, whole static graph in one request, own ESM linking. Overlap only with the flag on; prefetch still applies to the default runner and to all non-Vitest runners. See `analysis/vitest-12149-overlap.md`.

## Drafts (not posted)

- `handoff/drafts/issue-prefetch.md`: issue text for vitejs/vite, to open only if the team agrees. Before posting: check Vite's CONTRIBUTING for AI disclosure; consider rerunning the svelte.dev and vinext Vitest suites on 435ab59 (Vitest numbers are from 7dff772, before the limit).
- `handoff/drafts/comment-24094.md`: GitHub comment for #24094; the user chose to message Discord instead, kept for reference.

## Artifacts (claude.ai)

- Full page: https://claude.ai/artifact/RD4VDnYPaUV2hfZPzSVFPk (v23, shared "anyone with the link"). Sources are in `handoff/artifacts.tgz` (a tarball so the repo's formatter doesn't rewrite them): `tar -xzf handoff/artifacts.tgz` gives `artifacts/page.tmpl.html`, `phases.svg`, `cumulative.svg` and `build.py`; `python3 artifacts/build.py` writes the published HTML (verified byte-identical to v23). Don't commit the extracted HTML: the pre-commit formatter rewrites it. Republish with the Artifact tool using `url` after an `action: "read"`.
- Pre-transform-only page: https://claude.ai/artifact/AeUuznuUrB1Rz4aYicsddk (v2, private). Source `artifacts/pretransform-benchmarks.html` in the same tarball (self-contained, byte-identical to v2).
- The user's wording preferences on these pages: "first page request time" (not cold/TTFB), "limit" (not cap), "beyond noise", plain English, no mention of "stall", full-width text, project names linked to repos, `#` anchors on headings.

## Other sessions

- "👑 vite runner prefetch" (session_018ogydcJSiUjWvXWeU6YvEr): detached by the user on 2026-12-03, now a standalone coordinator for the Rolldown-bundled / Rolldown module runner prototypes (its own handoff: commit 481395e on this branch). Not tracked here; don't message or archive it.
- All workers this session started are archived. No scheduled check-ins remain.
- session_018ogydbRik5CKX1dSrKj4s7 and session_018ogydarkrXaFvQ7yVdEoPN: earlier coordinators, idle; nothing to adopt from them.

## Gotchas (dated 2026-12-03)

- `@cloudflare/vite-plugin` bundles its own copy of Vite's module runner into workerd; to test a Vite build there, re-bundle `dist/node/module-runner.js` with `rolldown --format esm --platform neutral` and swap it in. Cloudflare users only get prefetch once the plugin rebundles from a Vite release that has it.
- Use one dependency-optimizer cacheDir per linked build; a shared one re-optimizes when switching builds.
- Nested `pnpm` inside pnpm 12 scripts fails ("Exec format error") in the cloud container; call `node_modules/.bin/*` directly (e.g. `build-types-roll`, `build-types-check`).
- Vitest 4.1 drops `staticImports` in `getCachedResult` and the fs-cache metadata; the passthrough patch is in `bench-data/vitest-prefetch/*/scripts/`. (Corrected 2026-12-22: Vitest 5.1.2 defaults `fsModuleCache` to true, since 5.0.4; `getCachedResult` in 5.1.2 still drops `staticImports`, so the passthrough patch is still needed. Vitest 5.2.0-beta adds `fetchWarmModules`, one RPC for already-transformed modules; vitest#12149 is still an unmerged draft.)

## Gotchas (dated 2026-12-09)

- Worker sessions start with git config naming Claude; three of five workers pushed commits as Claude before a reminder. Rewriting them needed a force-push that the auto-mode check refused in two workers; the user approved it in each worker's session.
- svelte.dev's dev server returns 500 unless `donors.{js,jpg}` are copied to `contributors.{js,jpg}`; it also needs Node 24 (the container has 22).
- The Vitest fetch-timing patch takes two arguments (the vitest dir and the @vitest/runner dir).

## Vitest rerun on 435ab59 (2026-12-09, done)

Coordinator session_018ogyda5U4UsKe3Ro43LZRg ("👑 vite prefetch proposal (r2)") ran one Sonnet worker per brief. Numbers are worker-reported; branches and commit identities were checked. Each container differs, so compare only within a branch. `handoff/drafts/issue-prefetch.md` already carries these results (fb8e4a5).

| Suite                           | main   | B−A                                               | Branch @ SHA                                     |
| ------------------------------- | ------ | ------------------------------------------------- | ------------------------------------------------ |
| vinext integration, cold / warm | 82.2 s | −16.6% / −15.1%, all rounds beyond A/A            | wip/vitest-prefetch-final-vinext @ 42237fa       |
| svelte.dev, cache off / warm    | 8.82 s | −16% (5/5 beyond A/A) / −10% (not established)    | wip/vitest-prefetch-final-svelte.dev @ 4017de7   |
| elk, cold / warm                | 7.95 s | −11.8% (4/5 beyond A/A) / −5.9% (not established) | wip/vitest-prefetch-final-elk @ 77c673b          |
| vinext unit, cold               | 24.9 s | −3.5%, 3/5 rounds inside A/A                      | (vinext branch)                                  |
| react-router-website            | 3.4 s  | within noise                                      | wip/vitest-prefetch-final-react-router @ d521e9e |
| tanstack.com chat               | 36.3 s | −0.3%, within noise                               | wip/vitest-prefetch-final-tanstack @ fbdc3a9     |

- Limit of 64 on the svelte.dev dev server (cold `/`, 10 rounds): 435ab59 3,514 ms vs 7dff772 3,407 ms (+3%), beyond the main/main spread in only 2 of 10 rounds; main 4,856 ms. Data in the svelte.dev branch.
- react-router comparison (`compare/` in its branch): 7dff772 and 435ab59 without the pre-transform skip are both within A/A of 435ab59. Vitest sets `preTransformRequests: false` itself, so the skip is a no-op under Vitest (worker-reported, not checked in Vitest's source); max in-flight prefetches was 16, so the limit is never reached. The earlier −11.3 ms/file gain was noise.
- vinext integration: main was rarely in its fast mode this time (4 of 24 runs under 76 s); every B run took 54–71 s.
- Open: the earlier vinext README doesn't describe the @cloudflare/vite-plugin module-runner swap; the rerun applied it to all sides. The earlier integration numbers were similar (−15.7 s), so it likely had it.
- The issue draft's sentence "each svelte.dev test file spends about 1.4 s loading modules and only 60 ms running tests" is from the earlier, slower container (the rerun measured about 1.0 s load per file on main); left unchanged.

## Vitest main rerun (2026-12-22, done)

Vitest main 5570eb0 built from source with a `staticImports` passthrough patch (getCachedResult, fs module cache, repeat fetches and the fetchWarmModules snapshot) on every side; Vitest defaults (fsModuleCache on); A = A2 = Vite 7ef42b1, B = 435ab59; cold = caches cleared, warm = next run. Worker-reported; branches and commit identities checked.

| Suite                         | cold B−A                                                     | warm B−A               | Vitest 4.1 (cold) | Branch @ SHA                                  |
| ----------------------------- | ------------------------------------------------------------ | ---------------------- | ----------------- | --------------------------------------------- |
| vinext integration (workerd)  | −16.8% over 10 rounds (bimodal; −9% / −13% within each mode) | −14.5%, 5/5 beyond A/A | −16.6%            | wip/vitest-main-prefetch-vinext @ 1346c44     |
| elk (nuxt environment)        | −13.1%, 5/5 beyond A/A                                       | −6.9%, 3/5 beyond A/A  | −11.8%            | wip/vitest-main-prefetch-elk @ 883889f        |
| svelte.dev (node environment) | −0.2%, within noise                                          | +4.4%, within noise    | −16%              | wip/vitest-main-prefetch-svelte.dev @ 27c54e9 |

- svelte.dev: Vitest main's prewarm (server transforms the test file graph in parallel) plus fetchWarmModules leave about one fetch RPC per test file, so prefetch has nothing left to save. With fetchWarmModules disabled, prefetch saved ~40 ms load per file but no established wall gain; prewarm alone was not isolated.
- Prewarm never runs for elk (nuxt environment) or the workerd pool. fetchWarmModules ran everywhere but returned ~2 entries per call on vinext (snapshot taken at the setup file's first import) and did not remove elk's warm gain.
- Vitest main breaks @cloudflare/vitest-plugin 1.9.2 / 1.13.2 (its node:vm shim lacks measureMemory, since vitest 22942f4fc); the vinext worker stubbed it on all sides.
- The @cloudflare/vite-plugin bundled-runner swap has no effect in the vinext integration suite: workerd loads the linked Vite's dist (resolves the 2026-12-09 open question).
- Implication: on Vitest main, prefetch mainly helps where Vitest's prewarm doesn't run (custom environments such as nuxt, the workerd pool). The Vitest table in vitejs/vite#24373 is from Vitest 4.1 and overstates the gain for node-environment suites.

## Next steps

1. The team agreed on Discord; the user opened vitejs/vite#24373 on 2026-12-09 from `handoff/drafts/issue-prefetch.md`. Related and not linked from it: vitejs/vite#23821 (same problem, open, no maintainer comments) and its draft PR vitejs/vite#23822 (runner scans code for `__vite_ssr_import__`, limit 16, HMR-based reuse; rejected a server-side import list over runner/server version skew). Keep the `wip/vitest-prefetch-final-*` and `-data` branches while #24373 is open: the issue links them.
2. Branches for the user to delete when done (the cloud git proxy may refuse remote deletes): wip/module-runner-prefetch-{unlimited,data,issue-order,stall-fix,final}, wip/module-runner-reuse-prototype(-data, keep until the proposal settles), wip/framework-pretransform-{tanstack,react-router,solid}, wip/framework-prefetch-{tanstack,vinext,astro,solid,react-router}, wip/vitest-prefetch-{tanstack,vinext,react-router,elk,svelte.dev}, wip/vitest-prefetch-final-{tanstack,vinext,react-router,elk,svelte.dev}, wip/vitest-main-prefetch-{vinext,elk,svelte.dev}.
