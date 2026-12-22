cd /home/user/bench; . ./env.sh
until grep -q COUNTS-DONE logs/counts.log; do sleep 2; done
R="python3 h/bench.py rounds"
for s in svelte.dev elk react-router; do $R $s cold 0 10 A,A2,B,D,N; $R $s warm 0 10 A,A2,B,N; done
for s in vinext-integration vinext-unit tanstack; do $R $s cold 0 6 A,A2,B,D,N; $R $s warm 0 6 A,A2,B,N; done
for s in react-router elk svelte.dev vinext-unit tanstack vinext-integration; do python3 h/bench.py count $s warm B; done
echo ROUNDS-DONE
