pairs: 12 (odd: C first, even: N first)

| metric               | C mean | N mean | N−C mean | SE   | t     | N higher in | C first | N first | per pair                                                                           |
| -------------------- | ------ | ------ | -------- | ---- | ----- | ----------- | ------- | ------- | ---------------------------------------------------------------------------------- |
| wall s               | 115.42 | 112.25 | -3.18    | 1.86 | -1.7  | 4/12        | -3.08   | -3.28   | -1.28, 2.55, -0.08, 1.09, 1.88, -17.21, -12.83, -3.60, -5.40, -6.71, -0.75, 4.24   |
| load ms/file         | 220.7  | 178.5  | -42.3    | 3.1  | -13.8 | 0/12        | -43.1   | -41.4   | -40.0, -40.9, -39.2, -42.2, -35.8, -59.2, -58.0, -50.5, -50.7, -31.7, -35.0, -23.9 |
| tests ms/file        | 1051.2 | 1038.4 | -12.9    | 19.5 | -0.7  | 7/12        | -9.3    | -16.4   | 5.3, 53.2, 25.6, 34.6, 40.6, -150.2, -121.7, -5.8, -14.2, -77.5, 8.5, 47.3         |
| load + tests ms/file | 1271.9 | 1216.8 | -55.1    | 21.7 | -2.5  | 3/12        | -52.4   | -57.8   | -34.6, 12.3, -13.6, -7.6, 4.8, -209.4, -179.8, -56.2, -65.0, -109.2, -26.5, 23.4   |
| peak RSS MB          | 782    | 861    | 79       | 5    | 16.1  | 12/12       | 86      | 73      | 72, 72, 99, 62, 106, 56, 70, 95, 78, 57, 88, 95                                    |

Test time per file, mean over the pairs: N slower in 202 of 306 files; 73 slower and 11 faster beyond 2.2 SE of the file's own pairs.

| file                                                 | C ms  | N−C ms | SE   |
| ---------------------------------------------------- | ----- | ------ | ---- |
| packages/nitro-server/test/nitro-config.test.ts      | 11334 | 1489   | 363  |
| packages/nuxt/test/route-rules-template.test.ts      | 5804  | 388    | 207  |
| packages/nuxt/test/update-runtime-config.test.ts     | 1091  | 305    | 44   |
| packages/nuxt/test/external-config-files.test.ts     | 1777  | 271    | 104  |
| packages/nuxt/test/builtin-module-options.test.ts    | 1637  | 230    | 60   |
| packages/nuxt/test/modules.test.ts                   | 1512  | 221    | 71   |
| packages/nuxt/test/load-nuxt.test.ts                 | 4657  | 205    | 140  |
| packages/vite/test/optimize-deps.test.ts             | 1214  | 203    | 41   |
| packages/nuxt/test/components-watch-dirs.test.ts     | 1329  | 194    | 60   |
| packages/kit/test/load-nuxt-config.test.ts           | 1215  | 184    | 76   |
| packages/nuxt/test/shared-dir-config.test.ts         | 1953  | 171    | 55   |
| packages/vite/test/replace.test.ts                   | 103   | 161    | 12   |
| packages/nuxt/test/imports-preset-resolution.test.ts | 1853  | 156    | 135  |
| packages/vite-server/test/dev.test.ts                | 144   | 140    | 18   |
| packages/nuxt/test/template-diagnostics.test.ts      | 3361  | 127    | 91   |
| packages/nitro-server/test/runtime-config.test.ts    | 86    | 119    | 15   |
| packages/nuxt/test/vitest-cache-key.test.ts          | 5792  | 113    | 235  |
| packages/nitro-server/test/legacy-storage.test.ts    | 95    | 110    | 13   |
| packages/nuxt/test/schema-watch.test.ts              | 2777  | 108    | 119  |
| packages/nuxt/test/close-retention.test.ts           | 1902  | 107    | 62   |
| packages/vite/test/client-manifest.test.ts           | 10164 | -568   | 404  |
| packages/vite/test/client-chunks.test.ts             | 13226 | -626   | 649  |
| packages/vite/test/fs.test.ts                        | 7957  | -1022  | 822  |
| packages/vite/test/allowed-hosts.test.ts             | 3285  | -1282  | 688  |
| packages/nuxt/test/builder.test.ts                   | 42500 | -2267  | 268  |
| packages/nuxt/test/cache.test.ts                     | 42739 | -2611  | 1316 |
