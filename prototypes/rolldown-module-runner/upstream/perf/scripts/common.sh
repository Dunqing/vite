# common.sh: checks shared by the pull-harness round scripts (sourced)
W=/home/user/w; S=$W/scripts; RD=/home/user/rolldown/packages/rolldown
export ROLLDOWN_MODULE_RUNNER_PATH=$RD/dist/experimental-module-runner.mjs
export PATH=/opt/node24/bin:$PATH
verify() { # app dir (where node_modules/vite and vitest live)
  bash $S/link.sh
  local want=$W/vite-M/packages/vite
  for v in $1/node_modules/vite $W/vitest/packages/vitest/node_modules/vite; do
    [ "$(readlink -f $v)" = "$want" ] || { echo VERIFY-FAIL vite $v; exit 3; }; done
  [ "$(readlink -f $1/node_modules/vitest)" = $W/vitest/packages/vitest ] || { echo VERIFY-FAIL vitest; exit 3; }
  [ "$(readlink -f $want/node_modules/rolldown)" = $RD ] || { echo VERIFY-FAIL rolldown; exit 3; }
  [ "$(git -C /home/user/rolldown rev-parse --short=8 HEAD)" = 5c4ad564 ] || { echo VERIFY-FAIL rolldown-sha; exit 3; }
  ls $RD/dist/*.node > /dev/null || { echo VERIFY-FAIL binding; exit 3; }
  grep -q rolldownRunnerPatch $W/vitest/packages/vitest/dist/chunks/*.js || { echo VERIFY-FAIL vitest-patch; exit 3; }
}
summarize() { # log -> files tests
  local clean; clean=$(sed 's/\x1b\[[0-9;]*m//g' $1)
  files=$(echo "$clean" | grep -E '^ +Test Files ' | tail -1 | sed 's/^ *Test Files *//')
  tests=$(echo "$clean" | grep -E '^ +Tests ' | tail -1 | sed 's/^ *Tests *//')
}
rounds() { # run function name, side list
  local fn=$1; shift; read -ra SL <<< "$*"
  for side in "${SL[@]}"; do $fn $side r0; done
  for i in 1 2 3 4 5; do k=$(( (i-1) % ${#SL[@]} ))
    for side in "${SL[@]:$k}" "${SL[@]:0:$k}"; do $fn $side r$i; done; done
  echo DONE
}
