cd /home/user/bench/vite-$1; export PATH=/opt/node24/bin:$PATH NO_COLOR=1
timeout 280 pnpm exec vitest run ${2:-} > ../logs/unit-$1.log 2>&1; echo "unit $1 exit $?"; grep -E "^ +(Tests|Test Files) " ../logs/unit-$1.log; grep "^ FAIL" ../logs/unit-$1.log | sort -u > ../logs/unit-$1.fail; wc -l < ../logs/unit-$1.fail
