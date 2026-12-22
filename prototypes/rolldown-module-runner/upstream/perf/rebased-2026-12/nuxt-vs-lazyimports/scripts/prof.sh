# prof.sh (sourced): go <side> <label> <files...>: one vitest process, one worker, output in $Q; EXTRA = extra vitest args
Q=/tmp/claude-0/s/967638480997/scratchpad/prof; mkdir -p $Q
export NEW_SHA=61f68d34; . /home/user/w/scripts/common.sh; out=$Q; label=prof; use N $W/nuxt; cd $W/nuxt
go(){ local s=$1 l=$2; shift 2; use $s $W/nuxt; cd $W/nuxt; local e=""; [[ $s = N* ]] && e="--config vitest.runner.config.mts"; [ $s = V ] && e="--config vitest.lazy.config.mts"
 VITEST_ROLLDOWN_MODULE_RUNNER=$(runner_flag $s) PHASE_OUT=$Q/$l-$s.json ./node_modules/.bin/vitest run $e --project unit --maxWorkers=${MW:-1} --no-fsModuleCache $EXTRA "$@" --reporter=dot --reporter=$W/scripts/phase.mjs > $Q/$l-$s.log 2>&1; }
