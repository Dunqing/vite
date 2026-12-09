Title: 🛠️ vite prefetch Vitest rerun svelte.dev

You are a worker for coordinator session {COORDINATOR_SESSION_ID} (Vite module runner prefetch proposal). Attach Dunqing/dotfiles first as your CLAUDE.md says. Title: keep "🛠️ ..." while working; retitle yourself "✅ ..." when done or "🙋 ..." when blocked (your id is session_ + $CLAUDE_CODE_REMOTE_SESSION_ID without the cse_ prefix), then send_message the coordinator.

Goal: rerun the Vitest whole-suite benchmark for ONE project, svelte.dev, on the final prefetch commit, so the issue's Vitest table no longer says "these runs predate the limit of 64". Benchmark only; no Vite code changes.

State (Dunqing/vite):

- main side: 7ef42b1 (vite main the prefetch commit sits on).
- prefetch side: feat/module-runner-prefetch = 435ab59 (adds the limit of 64 at once and the pre-transform skip on top of the earlier 7dff772 build).
- Earlier run, its harness, scripts and README: branch wip/module-runner-reuse-prototype-data (checked out), bench-data/vitest-prefetch/svelte.dev/ (scripts/, README). Read that README first and reuse its setup exactly (project commit, Vitest version, Vitest passthrough patch for staticImports, fetch-timing patch, cache-off default, sides A / A2 / B, 5 rounds rotated, mean wall time). Only B changes: build it from 435ab59 instead of 7dff772.
- Gotchas (2026-12-03): one dependency-optimizer cacheDir per linked build; nested pnpm inside pnpm scripts fails in the cloud container, call node_modules/.bin/* directly; Vitest 4.1 drops staticImports unless patched.

Second task in the same session, after the Vitest run: settle the cost of the limit of 64 on the svelte.dev dev server (one module has 1,244 static imports). Use the harness in bench-data/waterfall-svelte.dev/ (rounds5.sh and its README): cold first page request time for `/`, 10 rotated rounds, sides main 7ef42b1, main again as an A/A control, 7dff772 (no limit) and 435ab59. Report 435ab59 vs 7dff772 and whether the difference is beyond the A/A spread. Push it to the same branch under its own folder.

Check that the prefetch actually ran on B (prefetch count > 0, as the earlier README did) and that test results match across sides.

Results: push raw data, scripts and a short README (setup, table: A / A2 / B mean wall, B−A with how many rounds beyond A/A, load per file, comparison with the earlier 7dff772 numbers) to a new branch wip/vitest-prefetch-final-svelte.dev on Dunqing/vite, pushed as you go. Pushing that branch needs no approval. Don't push to other branches, and don't post anything on GitHub.

Report to the coordinator in a few lines: the table row(s) (main wall, % change, within noise or not), prefetch count, test results identical or not, the branch SHA, and anything surprising. Send it also if blocked or when a usage-limit warning appears. The user's decisions come relayed from the coordinator session above.
