# Recreating the harness (2026-12-02, cloud container, Node 22, 4 vCPU)

1. `bash setup.sh`: native-dom main worktree, `setup-repo`, `napi build --platform --release --features layout` in
   packages/native-core, build @native-dom/runtime + @native-dom/vitest, then base-ui-solid 7110af2c and vueuse 6680e578
   with `corepack pnpm install --frozen-lockfile` (CI=true). Needs Dunqing/native-dom attached (read).
2. Install copies: `bash <native-dom>/research/browser-mode/scripts/perf/t58/install.sh <nd-main> $W/ndA $W/base-ui-solid $W/vueuse`, same for ndB.
3. base-ui-solid: copy <native-dom>/research/browser-mode/data/2026-12-02-t195/configs/base-ui-solid.vitest.package.config.mts to
   vitest.package.config.mts and research/browser-mode/scripts/perf/t146/configs/base-ui-solid/base-ui-solid-commands.ts into the checkout;
   file list: research/browser-mode/scripts/perf/t155/files/base-ui-solid/files.txt -> $W/files/base-ui-solid/files.txt;
   phase.mjs -> $W/phase.mjs. vueuse: copy <nd-main>/benchmarks/realworld-configs/vueuse/vitest.native-dom.config.ts.
4. Per suite, move the vite dir Vitest resolves (node_modules/.pnpm/vite@.../node_modules/vite) to `.orig` and write its path to
   $W/vite-link-path-<suite>; ph.sh symlinks it to a Vite build per side. Patch the suite's Vitest with
   ../synthetic/patch-vitest-static-imports.mjs (and t196's research/vitest/scripts/t196/patch-prefetch.mjs if comparing t196).
5. Vite builds: `./node_modules/.bin/rolldown --config rolldown.config.ts` in packages/vite (pnpm 12 scripts need
   npm_config_manage_package_manager_versions=false). Main build from a worktree with node_modules symlinked to the checkout's.
