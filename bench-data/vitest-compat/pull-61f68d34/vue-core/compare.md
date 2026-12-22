| side | result                                                                               |
| ---- | ------------------------------------------------------------------------------------ |
| C    | files 185 passed / 0 failed / 0 other; tests 4416 passed / 0 failed / 6 skipped+todo |
| N    | files 184 passed / 1 failed / 0 other; tests 4415 passed / 1 failed / 6 skipped+todo |

Files whose result differs (1):

| file                                                            | C (failed/tests) | N (failed/tests) | first error (failing side)                                                                                                                                                                                                      |
| --------------------------------------------------------------- | ---------------- | ---------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| home/user/w/core/packages/reactivity/**tests**/computed.spec.ts | passed 0/49      | failed 1/49      | AssertionError: expected 40.17184300000008 to be less than 30 ⏎ at /home/user/w/core/packages/reactivity/**tests**/computed.spec.ts:1111:35 ⏎ at file:///home/user/w/vitest/packages/vitest/dist/chunks/run.8JD9wafT.js:2313:35 |
