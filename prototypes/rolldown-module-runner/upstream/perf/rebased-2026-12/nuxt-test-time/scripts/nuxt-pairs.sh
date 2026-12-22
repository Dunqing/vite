# nuxt-pairs.sh: classic (C) against the module runner (N) on nuxt `unit`, 12 pairs with the order swapped every pair,
# after one discarded warm-up each. The pair count was fixed before any result was seen. Needs NEW_SHA.
o=${OUT:-/home/user/w/out/nuxt-pairs}; mkdir -p $o
one() { OUT=$o ONLY=$1 LABEL=$2 bash /home/user/w/scripts/rounds-nuxt.sh; }
one C w0; one N w0
for i in 1 2 3 4 5 6 7 8 9 10 11 12; do
  if [ $((i % 2)) = 1 ]; then s="C N"; else s="N C"; fi
  for x in $s; do one $x p$i; done
done
