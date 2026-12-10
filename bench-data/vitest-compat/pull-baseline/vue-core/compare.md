| side | result |
| --- | --- |
| C | files 185 passed / 0 failed / 0 other; tests 4416 passed / 0 failed / 6 skipped+todo |
| N | files 181 passed / 4 failed / 0 other; tests 4289 passed / 73 failed / 6 skipped+todo |

Files whose result differs (4):

| file | C (failed/tests) | N (failed/tests) | first error (failing side) |
| --- | --- | --- | --- |
| home/user/w/core/packages/compiler-sfc/__tests__/compileStyle.spec.ts | passed 0/26 | failed 3/26 | ReferenceError: __dirname is not defined ⏎     at /home/user/w/core/packages/compiler-sfc/__tests__/compileStyle.spec.ts:475:30 ⏎     at file:///home/user/w/vitest/packages/vitest/dist/chunks/run.8JD9wafT.js:2313:35 |
| home/user/w/core/packages/runtime-core/__tests__/helpers/renderSlot.spec.ts | passed 0/14 | failed 0/0 | Cannot access 'devtools' before initialization |
| home/user/w/core/packages/runtime-core/__tests__/scheduler.spec.ts | passed 0/40 | failed 0/0 | Cannot access 'ErrorTypeStrings' before initialization |
| home/user/w/core/packages/server-renderer/__tests__/render.spec.ts | passed 0/219 | failed 70/219 | ReferenceError: require is not defined ⏎     at renderToNodeStream (/home/user/w/core/packages/server-renderer/src/renderToStream.ts:118:28) ⏎     at renderToStream (/home/user/w/core/packages/server-renderer/__tests__/render.spec.ts:49:26) |
