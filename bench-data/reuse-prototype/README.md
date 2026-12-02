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
