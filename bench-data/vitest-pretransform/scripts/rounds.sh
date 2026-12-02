# rounds.sh <suite> <first> <last> sides...: side order rotated each round (round 0 = warm-up w0)
suite=$1 a=$2 b=$3; shift 3; sides=("$@"); n=${#sides[@]}
mkdir -p /home/user/w/out/$suite
for ((r=a; r<=b; r++)); do k=$(( r % n )); lab=r$r; [ $r = 0 ] && lab=w0
  for ((i=0; i<n; i++)); do bash /home/user/w/scripts/ph.sh $suite ${sides[$(( (i+k) % n ))]} $lab 2>&1 | tee -a /home/user/w/out/$suite/rounds.log; done
done
echo ROUNDS-DONE $suite $a $b
