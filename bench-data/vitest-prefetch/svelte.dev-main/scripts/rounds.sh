# rounds.sh <first> <last>: sides A A2 B rotated each round (round 0 = warm-up w0); each side runs cold then warm
a=$1 b=$2; sides=(A A2 B); n=3; mkdir -p ${OUT:=/home/user/w/out}; export OUT
for ((r=a; r<=b; r++)); do k=$(( r % n )); lab=r$r; [ $r = 0 ] && lab=w0
  for ((i=0; i<n; i++)); do bash /home/user/w/scripts/run.sh ${sides[$(( (i+k) % n ))]} $lab 2>&1 | tee -a $OUT/rounds.log; done
done
echo ROUNDS-DONE $a $b
