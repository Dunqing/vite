# exp-nuxt.sh: single-variable variants of the nuxt `unit` timed set (investigation of N on nuxt).
# Usage: OUT=<dir> REPS=<n> bash exp-nuxt.sh <variant>...   variant = <side>-<node>-<vitest>[-<extra>]
#   side: C | C2 (same as C, A/A) | N | V;  node: 22 | 24;  vitest: 12149 (the #12149 build) | 512 (the app's npm Vitest 5.1.2, C only)
#   extra: prescan (RMR_PRESCAN=$PRESCAN_LIST, N only: patch-vitest-prescan.mjs) | cache (drop --no-fsModuleCache) | nocc (NODE_DISABLE_COMPILE_CACHE=1: Vitest 5.2 then leaves Node's compile cache off)
# BINDING=<name> or variant extra rd<name>: copy $W/out/bindings/<name>.node into Rolldown's dist before the run.
# LOCK=1 sets ROLLDOWN_DEV_LOCK_TIMING=<out>/<variant>-<rep>.lock.jsonl (Rolldown lock-timing build).
# PROFILE=1 records N's runner phases (RMR_PROFILE) in <out>/<variant>-<rep>.prof/.
# Variants run interleaved, REPS times. Links: Vite M, rolldown = /home/user/rolldown (checked before each run).
W=/home/user/w; S=$W/scripts; out=${OUT:-$W/out/exp}; mkdir -p $out
filters=$(cat ${FILES:-$W/out/nuxt-files.txt} | tr "\n" " ")
VITE_DIR=$(ls -d $W/app/node_modules/.pnpm/vite@8.4.0*/node_modules/vite)
VT_DIR=$(ls -d $W/app/node_modules/.pnpm/vitest@5.1.2*/node_modules/vitest)
export ROLLDOWN_MODULE_RUNNER_PATH=/home/user/rolldown/packages/rolldown/dist/experimental-module-runner.mjs
bash $S/link.sh M
run() { # variant rep
  local v=$1 rep=$2; IFS=- read -r side nodev vt extra <<< "$v"
  if [ $vt = 512 ]; then ln -sfn "$VT_DIR.orig" "$VT_DIR"; else ln -sfn $W/vitest/packages/vitest "$VT_DIR"; fi
  [ "$(readlink -f $VITE_DIR/node_modules/rolldown)" = /home/user/rolldown/packages/rolldown ] || { echo VERIFY-FAIL rolldown; exit 3; }
  # extra rd<name>: Rolldown's binding is $W/out/bindings/<name>.node for this run (other variants: $BINDING if set)
  local bind=""; case "$extra" in rd*) bind=${extra#rd} ;; *) bind=$BINDING ;; esac
  if [ -n "$bind" ]; then
    local bsrc=$W/out/bindings/$bind.node bdst=/home/user/rolldown/packages/rolldown/dist/rolldown-binding.linux-x64-gnu.node
    cmp -s $bsrc $bdst || cp $bsrc $bdst
    cmp -s $bsrc $bdst || { echo VERIFY-FAIL binding $bind; exit 3; }
  fi
  local cfg="" rr=0 cache="--no-fsModuleCache"
  [ $side = V ] && cfg="--config vitest.lazy.config.mts"
  [ $side = N ] && { cfg="--config vitest.runner.config.mts"; rr=1; }
  [ "$extra" = cache ] && cache=""
  local nocc=""; [ "$extra" = nocc ] && nocc=1
  local tag=$v-$rep log=$out/$v-$rep.log s=$(date +%s%N) envs=()
  [ -n "$nocc" ] && envs+=(NODE_DISABLE_COMPILE_CACHE=1)
  [ "$extra" = prescan ] && envs+=(RMR_PRESCAN=$PRESCAN_LIST RMR_PRESCAN_OUT=$out/$tag.prescan.json)
  [ -n "$PROFILE" ] && [ $side = N ] && { mkdir -p $out/$tag.prof; envs+=(RMR_PROFILE=$out/$tag.prof); }
  [ -n "$LOCK" ] && envs+=(ROLLDOWN_DEV_LOCK_TIMING=$out/$tag.lock.jsonl)
  (cd $W/app && PATH=/opt/node$nodev/bin:$W/tools/node_modules/.bin:$PATH VITEST_ROLLDOWN_MODULE_RUNNER=$rr \
    BENCH_STATS=$out/$tag.stats.json PHASE_OUT=$out/$tag.phase.json \
    env "${envs[@]}" timeout 1200 ./node_modules/.bin/vitest run $cfg --project unit --maxWorkers=4 $cache $EXTRA_ARGS $filters \
    --reporter=dot --reporter=$S/phase.mjs > $log 2>&1)
  local rc=$? ms=$(( ($(date +%s%N)-s)/1000000 ))
  local files=$(sed 's/\x1b\[[0-9;]*m//g' $log | grep -E '^ +Test Files ' | tail -1 | sed 's/^ *Test Files *//')
  local nv=$(cd $W/app && /opt/node$nodev/bin/node -v) vv=$(node -p "require('$W/app/node_modules/vitest/package.json').version")
  echo "{\"variant\":\"$v\",\"rep\":$rep,\"binding\":\"$bind\",\"node\":\"$nv\",\"vitest\":\"$vv\",\"exit\":$rc,\"wallMs\":$ms,\"files\":\"$files\"}" | tee -a $out/results.jsonl
}
for rep in $(seq 1 ${REPS:-3}); do for v in "$@"; do run $v $rep; done; done
ln -sfn $W/vitest/packages/vitest "$VT_DIR"
echo DONE
