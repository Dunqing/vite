Title: 🛠️ vite prefetch Vitest rerun vinext

You are a worker for coordinator session {COORDINATOR_SESSION_ID} (Vite module runner prefetch proposal). Attach Dunqing/dotfiles first as your CLAUDE.md says. Title: keep "🛠️ ..." while working; retitle yourself "✅ ..." when done or "🙋 ..." when blocked (your id is session_ + $CLAUDE_CODE_REMOTE_SESSION_ID without the cse_ prefix), then send_message the coordinator.

Goal: rerun the Vitest whole-suite benchmark for ONE project, vinext template (LubomirGeorgiev/cloudflare-workers-nextjs-saas-template), on the final prefetch commit, so the issue's Vitest table no longer says "these runs predate the limit of 64". Benchmark only; no Vite code changes.

State (Dunqing/vite):

- main side: 7ef42b1 (vite main the prefetch commit sits on).
- prefetch side: feat/module-runner-prefetch = 435ab59 (adds the limit of 64 at once and the pre-transform skip on top of the earlier 7dff772 build).
- Earlier run, its harness, scripts and README: branch wip/module-runner-reuse-prototype-data (checked out), bench-data/vitest-prefetch/vinext/ (scripts/, README). Read that README first and reuse its setup exactly (project commit, Vitest version, any Vitest patches it used, cache-off default, sides A / A2 / B, 5 rounds rotated, mean wall time). Only B changes: build it from 435ab59 instead of 7dff772.
- Gotchas (2026-12-03): one dependency-optimizer cacheDir per linked build; nested pnpm inside pnpm scripts fails in the cloud container, call node_modules/.bin/* directly; @cloudflare/vite-plugin bundles its own copy of Vite's module runner into workerd: re-bundle dist/node/module-runner.js with `rolldown --format esm --platform neutral` and swap it in, as the earlier README describes.

Run both suites from the earlier README: unit (267 files) and integration (57 files, workerd pool). On integration, main was bimodal (6 of 24 A/A2 runs at 68-75 s instead of 86-94 s); report how many runs of each side land in each mode, and add rounds if 5 isn't enough to tell.

Check that the prefetch actually ran on B (prefetch count > 0, as the earlier README did) and that test results match across sides.

Results: push raw data, scripts and a short README (setup, table: A / A2 / B mean wall, B−A with how many rounds beyond A/A, load per file, comparison with the earlier 7dff772 numbers) to a new branch wip/vitest-prefetch-final-vinext on Dunqing/vite, pushed as you go. Pushing that branch needs no approval. Don't push to other branches, and don't post anything on GitHub.

Report to the coordinator in a few lines: the table row(s) (main wall, % change, within noise or not), prefetch count, test results identical or not, the branch SHA, and anything surprising. Send it also if blocked or when a usage-limit warning appears. The user's decisions come relayed from the coordinator session above.
