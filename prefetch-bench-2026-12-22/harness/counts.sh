cd /home/user/bench; . ./env.sh
for s in vinext-integration elk svelte.dev tanstack vinext-unit; do for x in "B" "B stock" "D" "N"; do python3 h/bench.py count $s cold $x || echo "FAIL $s $x"; done; done; echo COUNTS-DONE
