| side | result                                                                               |
| ---- | ------------------------------------------------------------------------------------ |
| C    | files 78 passed / 2 failed / 0 other; tests 1294 passed / 35 failed / 7 skipped+todo |
| N    | files 47 passed / 33 failed / 0 other; tests 926 passed / 37 failed / 4 skipped+todo |

Files whose result differs (32):

| file                                                                                         | C (failed/tests) | N (failed/tests) | first error (failing side)                                            |
| -------------------------------------------------------------------------------------------- | ---------------- | ---------------- | --------------------------------------------------------------------- |
| packages/vite/src/node/**tests**/environment.spec.ts                                         | passed 0/4       | failed 0/0       | Cannot access 'buildEnvironmentOptionsDefaults' before initialization |
| packages/vite/src/node/**tests**/filterRegex.spec.ts                                         | passed 0/4       | failed 0/0       | Cannot access 'buildEnvironmentOptionsDefaults' before initialization |
| packages/vite/src/node/**tests**/http.spec.ts                                                | failed 1/11      | failed 0/0       | Cannot access 'serverConfigDefaults' before initialization            |
| packages/vite/src/node/**tests**/optimizer/cacheDir.spec.ts                                  | passed 0/11      | failed 0/0       | Cannot access 'buildEnvironmentOptionsDefaults' before initialization |
| packages/vite/src/node/**tests**/optimizer/customExtensionBundleClose.spec.ts                | passed 0/1       | failed 0/0       | Cannot access 'serverConfigDefaults' before initialization            |
| packages/vite/src/node/**tests**/optimizer/lockfileHash.spec.ts                              | passed 0/3       | failed 0/0       | Cannot access 'buildEnvironmentOptionsDefaults' before initialization |
| packages/vite/src/node/**tests**/optimizer/resolve.spec.ts                                   | passed 0/1       | failed 0/0       | Cannot access 'buildEnvironmentOptionsDefaults' before initialization |
| packages/vite/src/node/**tests**/optimizer/rolldownDepPlugin.spec.ts                         | passed 0/12      | failed 0/0       | Cannot access 'buildEnvironmentOptionsDefaults' before initialization |
| packages/vite/src/node/**tests**/optimizer/tsconfig.spec.ts                                  | passed 0/2       | failed 0/0       | Cannot access 'buildEnvironmentOptionsDefaults' before initialization |
| packages/vite/src/node/**tests**/plugins/clientInjections.spec.ts                            | passed 0/1       | failed 0/0       | Cannot access 'buildEnvironmentOptionsDefaults' before initialization |
| packages/vite/src/node/**tests**/plugins/dynamicImportVar/parse.spec.ts                      | passed 0/11      | failed 0/0       | Cannot access 'buildEnvironmentOptionsDefaults' before initialization |
| packages/vite/src/node/**tests**/plugins/hooks.spec.ts                                       | passed 0/45      | failed 0/0       | Cannot access 'buildEnvironmentOptionsDefaults' before initialization |
| packages/vite/src/node/**tests**/plugins/import.spec.ts                                      | passed 0/13      | failed 0/0       | Cannot access 'buildEnvironmentOptionsDefaults' before initialization |
| packages/vite/src/node/**tests**/plugins/importAnalysisBuild.spec.ts                         | passed 0/13      | failed 0/0       | Cannot access 'buildEnvironmentOptionsDefaults' before initialization |
| packages/vite/src/node/**tests**/plugins/license.spec.ts                                     | passed 0/2       | failed 0/0       | Cannot access 'buildEnvironmentOptionsDefaults' before initialization |
| packages/vite/src/node/**tests**/plugins/modulePreloadPolyfill/modulePreloadPolyfill.spec.ts | passed 0/2       | failed 0/0       | Cannot access 'buildEnvironmentOptionsDefaults' before initialization |
| packages/vite/src/node/**tests**/plugins/resolve.spec.ts                                     | passed 0/3       | failed 0/0       | Cannot access 'buildEnvironmentOptionsDefaults' before initialization |
| packages/vite/src/node/**tests**/plugins/terser.spec.ts                                      | passed 0/4       | failed 3/4       | Build failed with 1 error: ⏎ ⏎ [plugin vite:terser]                   |
| packages/vite/src/node/**tests**/plugins/worker.spec.ts                                      | passed 0/16      | failed 0/0       | Cannot access 'buildEnvironmentOptionsDefaults' before initialization |
| packages/vite/src/node/**tests**/resolve.spec.ts                                             | passed 0/19      | failed 0/0       | Cannot access 'buildEnvironmentOptionsDefaults' before initialization |
| packages/vite/src/node/server/**tests**/hmr.spec.ts                                          | passed 0/2       | failed 0/0       | Cannot access 'buildEnvironmentOptionsDefaults' before initialization |
| packages/vite/src/node/server/**tests**/htmlSafeModulePaths.spec.ts                          | passed 0/38      | failed 0/0       | Cannot access 'buildEnvironmentOptionsDefaults' before initialization |
| packages/vite/src/node/server/**tests**/moduleGraph.spec.ts                                  | passed 0/3       | failed 0/0       | Cannot access 'buildEnvironmentOptionsDefaults' before initialization |
| packages/vite/src/node/server/**tests**/transformRequest.spec.ts                             | passed 0/4       | failed 0/0       | Cannot access 'buildEnvironmentOptionsDefaults' before initialization |
| packages/vite/src/node/server/**tests**/watcher.spec.ts                                      | passed 0/7       | failed 0/0       | Cannot access 'serverConfigDefaults' before initialization            |
| packages/vite/src/node/server/middlewares/**tests**/indexHtml.spec.ts                        | passed 0/29      | failed 0/0       | Cannot access 'serverConfigDefaults' before initialization            |
| packages/vite/src/node/ssr/**tests**/ssrLoadModule.spec.ts                                   | passed 0/15      | failed 0/0       | Cannot access 'serverConfigDefaults' before initialization            |
| packages/vite/src/node/ssr/**tests**/ssrStacktrace.spec.ts                                   | passed 0/3       | failed 0/0       | Cannot access 'serverConfigDefaults' before initialization            |
| packages/vite/src/node/ssr/runtime/**tests**/server-hmr.spec.ts                              | passed 0/7       | failed 0/0       | Cannot access 'serverConfigDefaults' before initialization            |
| packages/vite/src/node/ssr/runtime/**tests**/server-no-hmr.spec.ts                           | passed 0/1       | failed 0/0       | Cannot access 'serverConfigDefaults' before initialization            |
| packages/vite/src/node/ssr/runtime/**tests**/server-runtime.spec.ts                          | passed 0/71      | failed 0/0       | Cannot access 'serverConfigDefaults' before initialization            |
| packages/vite/src/node/ssr/runtime/**tests**/server-source-maps.spec.ts                      | passed 0/15      | failed 0/0       | Cannot access 'serverConfigDefaults' before initialization            |
