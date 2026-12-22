# rounds.sh <first> <last>: per side a cold run and right after it a warm run; side order rotated each round (0 = warm-up w0)
sides=(A A2 B)
for ((r=$1; r<=$2; r++)); do k=$(( r % 3 )); lab=r$r; [ $r = 0 ] && lab=w0
  for ((i=0; i<3; i++)); do side=${sides[$(( (i+k) % 3 ))]}; for st in cold warm; do bash /home/user/w/scripts/ph.sh $st $side $lab 2>&1 | tee -a /home/user/w/out/rounds.log; done; done
done
echo ROUNDS-DONE $1 $2
