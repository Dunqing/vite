# base-ui-solid browser mode on native-dom: Vite module runner prefetch

ZerNico/base-ui-solid 7110af2c (Vitest 5.1.0), t146/t195 config and 324-file pass-in-both list, `--maxWorkers=4`,
t75 mem-run2.mjs for wall and tree peak PSS, phase reporter for per-file load/import. native-dom main a06134b,
release binding built with `napi build --platform --release --features layout` (17,425,360 B). Node 22.23.4, 4 vCPU.
The suite's `vite` (8.3.8) is replaced per run by a symlink:
- base: vitejs/vite main 342ad04 (bundle build), ndA install
- aa: same build, ndB install (A/A control)
- pf: Dunqing/vite feat/module-runner-prefetch 69a00a8, ndA
- t196: main + native-dom t196 Vitest patch with VITEST_PREFETCH=1, ndA
Installed Vitest carries both t196's patch (inactive without the env var) and ../synthetic/patch-vitest-static-imports.mjs
(passes `staticImports` through Vitest's fs module cache; inactive unless Vite sends the field). Each side has its own fsModuleCachePath.
One warmup per side (w0), then 6 rounds with side order rotated (scripts/rounds.sh). Summary: bus-summary.md.
