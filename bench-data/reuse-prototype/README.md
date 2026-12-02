# Module runner: reuse within one load (prototype measurements)

Prototype: Dunqing/vite wip/module-runner-reuse-prototype a28829e (on feat/module-runner-prefetch 69a00a8).
Sides, each built with `./node_modules/.bin/rolldown --config rolldown.config.ts` in packages/vite:

- main / main-AA: vitejs/vite 342ad04, two separate builds (A/A control)
- branch: Dunqing/vite feat/module-runner-prefetch 69a00a8
- proto: Dunqing/vite wip/module-runner-reuse-prototype a28829e

Node 22.23.5, 4 vCPU cloud container, nothing else running during timed rounds.

## synthetic/

Graph: ../synthetic/gen.mjs 1000 (2,745 edges). run.mjs/worker.mjs/summ.mjs from ../synthetic/.

- `rounds.sh 1 8 <graph> syn.jsonl`: cold/warm, in process and worker; summary.md.
- `render-rounds.sh 1 6 <graph> 20 render.jsonl`: fresh server, cold load, then 20 renders of the same entry with a
  fresh runner per render (`fresh`) or one runner (`long`); render-summary.md.

## vitest-mocking/ (risk b)

vitest-dev/vitest fe3a7b2 (5.2.0-beta.1), `pnpm build`; its single Vite install (8.3.5) symlinked per side to the builds above.
Command: `npx vitest run --project threads mock` in test/unit (52 files), plus `reuse-probe` (do-mock-in-load.test.ts here).

- orig Vite 8.3.5: 52/52 files, 450 tests pass.
- branch 69a00a8: 50/52 (browserAutomocker, injector-mock fail on `#module-sync-enabled` with the symlinked build; same on proto).
- proto a28829e: 49/52; also test/mocking/factory.test.ts fails ("There was an error when mocking a module" caused by
  RangeError: Maximum call stack size exceeded; the vi.mock factory for log.ts imports log.ts). Probe fails: expected 'original' to be 'mocked'.
- With vitest-optout.diff (Vitest skips reuse while a mock is registered or pending), proto and branch both: 51/53 files, 350 tests pass.

## base-ui-solid/

Harness as ../../base-ui-solid (native-dom a06134b, release binding 17,425,360 B, research scripts at native-dom c6c65f7,
ZerNico/base-ui-solid 7110af2c, Vitest 5.1.0 with ../../synthetic/patch-vitest-static-imports.mjs, 324-file list, --maxWorkers=4).
Sides: main (342ad04, ndA), aa (second 342ad04 build, ndB), branch (69a00a8, ndA), proto (a28829e, ndA).
One warmup per side (w0), then 5 rounds with side order rotated. Summary: bus-summary.md.
