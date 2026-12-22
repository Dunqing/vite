# svelte-lazy.sh: N (lazyEvaluation removed) against Nlazy (dbce81a2) on svelte.dev, order swapped every pair, 10 pairs.
o=${OUT:-/home/user/w/out/svelte-lazy}; mkdir -p $o
one() { OUT=$o ONLY=$1 LABEL=$2 bash /home/user/w/scripts/rounds-svelte.sh; }
one Nlazy w; one N w
for i in 1 2 3 4 5 6 7 8 9 10; do
  if [ $((i % 2)) = 1 ]; then s="Nlazy N"; else s="N Nlazy"; fi
  for x in $s; do one $x p$i; done
done
