| side | result                                                                               |
| ---- | ------------------------------------------------------------------------------------ |
| C    | files 84 passed / 2 failed / 0 other; tests 1355 passed / 35 failed / 7 skipped+todo |
| N    | files 82 passed / 4 failed / 0 other; tests 1353 passed / 37 failed / 7 skipped+todo |

Files whose result differs (2):

| file                                                                       | C (failed/tests) | N (failed/tests) | first error (failing side)                                                                                                                                                                                                                                                                           |
| -------------------------------------------------------------------------- | ---------------- | ---------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| home/user/w/vite-M/packages/vite/src/node/**tests**/plugins/import.spec.ts | passed 0/13      | failed 1/13      | Error: Snapshot `runTransform > import all specifier 1` mismatched ⏎ at assertMatchResult (file:///home/user/w/vitest/packages/vitest/dist/chunks/index.-Gwnab2T.js:8088:23) ⏎ at Proxy.**INLINE_SNAPSHOT_OFFSET_3** (file:///home/user/w/vitest/packages/vitest/dist/chunks/index.-Gwnab2T.js:7960: |
| home/user/w/vite-M/packages/vite/src/node/**tests**/plugins/worker.spec.ts | passed 0/16      | failed 1/16      | Build failed with 1 error: ⏎ ⏎ [plugin vite:worker]                                                                                                                                                                                                                                                  |
