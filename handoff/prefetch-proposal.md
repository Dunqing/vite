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
- Vitest 4.1 drops `staticImports` in `getCachedResult` and the fs-cache metadata; the passthrough patch is in `bench-data/vitest-prefetch/*/scripts/`. Vitest 5.1.2 still defaults `fsModuleCache` to false.

## Vitest rerun (2026-12-09, not started)

The user asked to rerun the Vitest benchmarks on 435ab59, one worker session per project, on the Sonnet model. Session session_018ogydarkrXaFvQ7yVdEoPN couldn't start them (session depth limit 8). Briefs are in `handoff/briefs/vitest-rerun-*.md` (svelte.dev, which also measures the limit's cost on the dev server; vinext; elk; react-router; tanstack). A coordinator started from the app creates one session per brief with model `sonnet`, source Dunqing/vite at this branch, the brief's title, and `{COORDINATOR_SESSION_ID}` replaced by its own id. Workers push to `wip/vitest-prefetch-final-<project>`. When they report, update the Vitest table in `handoff/drafts/issue-prefetch.md` and drop its "These Vitest runs were done before I added the limit of 64" sentence.

`handoff/drafts/issue-prefetch.md` is the current issue text (simple English, linked project names, reviewed against the data). Not posted.

## Next steps

1. Wait for the team's reply on Discord. If positive, open the issue from `handoff/drafts/issue-prefetch.md` (user confirms the exact text first; no agent posting without that).
2. Before the issue (the user asked for it): run the Vitest rerun above. Then update the Vitest table and the "Limit of 64" line in `handoff/drafts/issue-prefetch.md`, show the user the changed lines, and archive the workers once they have reported and are idle.
3. Branches for the user to delete when done (the cloud git proxy may refuse remote deletes): wip/module-runner-prefetch-{unlimited,data,issue-order,stall-fix,final}, wip/module-runner-reuse-prototype(-data, keep until the proposal settles), wip/framework-pretransform-{tanstack,react-router,solid}, wip/framework-prefetch-{tanstack,vinext,astro,solid,react-router}, wip/vitest-prefetch-{tanstack,vinext,react-router,elk,svelte.dev}.
