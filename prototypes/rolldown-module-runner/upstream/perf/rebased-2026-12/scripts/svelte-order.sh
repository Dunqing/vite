# svelte-order.sh: N against Nprev on svelte.dev with the order swapped every round (8 pairs), after one warm-up each.
o=${OUT:-/home/user/w/out/svelte-order}; mkdir -p $o
one() { OUT=$o ONLY=$1 LABEL=$2 bash /home/user/w/scripts/rounds-svelte.sh; }
one N w; one Nprev w
for i in 1 2 3 4 5 6 7 8; do
  if [ $((i % 2)) = 1 ]; then s="N Nprev"; else s="Nprev N"; fi
  for x in $s; do one $x o$i; done
done
