# rounds.sh <first> <last> sides...: side order rotated each round (round 0 = warm-up)
a=$1 b=$2; shift 2; sides=("$@"); n=${#sides[@]}
for ((r=a; r<=b; r++)); do k=$(( r % n )); lab=r$r; [ $r = 0 ] && lab=w0
  for ((i=0; i<n; i++)); do bash /home/user/w/ph.sh ${sides[$(( (i+k) % n ))]} $lab | tee -a /home/user/w/out/rounds.log; done
done
echo ROUNDS-DONE $a $b
