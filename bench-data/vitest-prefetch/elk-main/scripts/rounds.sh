# rounds.sh <first> <last>: side order rotated each round (round 0 = warm-up w0); per side a cold run then a warm one
sides=(A A2 B)
mkdir -p /home/user/w/out/{cold,warm}
for ((r=$1; r<=$2; r++)); do k=$(( r % 3 )); lab=r$r; [ $r = 0 ] && lab=w0
  for ((i=0; i<3; i++)); do s=${sides[$(( (i+k) % 3 ))]}
    for st in cold warm; do bash /home/user/w/scripts/ph.sh $st $s $lab 2>&1 | tee -a /home/user/w/out/$st/rounds.log; done
  done
done
echo ROUNDS-DONE $1 $2
