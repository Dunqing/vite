# common.sh (sourced): sides, builds and checks for the rebased-2026-12 runs.
#   C, C2  classic runner (C2 repeats C: the A/A spread)     V  vitest#12149 `lazyImports`
#   N      module runner, rebased Rolldown                   Nprev  module runner, previous build ea1598b8
# Every side but Nprev runs on the rebased Rolldown. Vite 833c1f0 and Vitest #12149 4e8041b on every side.
W=/home/user/w; S=$W/scripts
NEW=/home/user/rolldown OLD=/home/user/rolldown-old
NEW_SHA=${NEW_SHA:?short SHA of the rebased build} OLD_SHA=ea1598b8
export PATH=/opt/devtools/node-24.22.3/bin:$PATH
unset RMR_TOP_LEVEL_THIS ROLLDOWN_ENTRY_ALL_TESTS ROLLDOWN_LAZY_EVALUATION NAPI_RS_NATIVE_LIBRARY_PATH
use() { # side app-dir: link the side's Rolldown into Vite and check every build the run resolves
  local repo=$NEW sha=$NEW_SHA; [ "$1" = Nprev ] && { repo=$OLD sha=$OLD_SHA; }
  RD=$repo/packages/rolldown
  # Nlazy: dbce81a2, before lazyEvaluation was removed; its package dir is a copy beside the current one
  [ "$1" = Nlazy ] && RD=$repo/packages/rolldown-dbce
  export ROLLDOWN_MODULE_RUNNER_PATH=$RD/dist/experimental-module-runner.mjs
  bash $S/link.sh $RD
  local vite=$W/vite-M/packages/vite v
  for v in $2/node_modules/vite $W/vitest/packages/vitest/node_modules/vite; do
    [ "$(readlink -f $v)" = $vite ] || { echo VERIFY-FAIL vite $v; exit 3; }; done
  [ "$(readlink -f $2/node_modules/vitest)" = $W/vitest/packages/vitest ] || { echo VERIFY-FAIL vitest; exit 3; }
  [ "$(readlink -f $vite/node_modules/rolldown)" = $RD ] || { echo VERIFY-FAIL rolldown; exit 3; }
  [ "$(git -C $repo rev-parse --short=8 HEAD)" = $sha ] || { echo VERIFY-FAIL rolldown-sha; exit 3; }
  [ "$1" = Nlazy ] && sha=dbce81a2
  cmp -s $W/bins/$sha.node $RD/dist/rolldown-binding.linux-x64-gnu.node || { echo VERIFY-FAIL binding; exit 3; }
  grep -q rolldownRunnerPatch $W/vitest/packages/vitest/dist/chunks/*.js || { echo VERIFY-FAIL vitest-patch; exit 3; }
  echo "$label $1 rolldown $sha binding $(md5sum < $W/bins/$sha.node | cut -c1-8)" >> $out/builds.txt
}
runner_flag() { case $1 in N*) echo 1;; *) echo 0;; esac; }
summarize() { # log -> files tests
  local clean; clean=$(sed 's/\x1b\[[0-9;]*m//g' $1)
  files=$(echo "$clean" | grep -E '^ +Test Files ' | tail -1 | sed 's/^ *Test Files *//')
  tests=$(echo "$clean" | grep -E '^ +Tests ' | tail -1 | sed 's/^ *Tests *//')
}
rounds() { # run function name, side list: warm-up r0, then 5 rounds, the side list rotated by one each round
  local fn=$1 i k side; shift; local SL=("$@")
  for side in "${SL[@]}"; do $fn $side r0; done
  for i in 1 2 3 4 5; do k=$(( (i-1) % ${#SL[@]} ))
    for side in "${SL[@]:$k}" "${SL[@]:0:$k}"; do $fn $side r$i; done; done
  echo DONE
}
