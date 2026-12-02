# vueuse unit project (jsdom upstream) on native-dom, Node mode: no-regression check

vueuse/vueuse 6680e578 (Vitest 5.1.0), native-dom harness config benchmarks/realworld-configs/vueuse/vitest.native-dom.config.ts
(native-dom environment), `--maxWorkers=4`, run by ../base-ui-solid/scripts/ph-node.sh. Same builds and installs as ../base-ui-solid
(base: Vite main 342ad04, aa: same build on the ndB install, pf: feat/module-runner-prefetch 69a00a8; native-dom main a06134b).
The suite's vite 8.3.5 is replaced per run by a symlink. One warmup per side, then 4 rotated rounds. Same 5 known failures in every run
(upstream's set; t196 saw the same). Summary: vueuse-summary.md.
