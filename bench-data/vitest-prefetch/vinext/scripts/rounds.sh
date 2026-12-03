# rounds.sh <suite> <state> <first> <last> sides...: side order rotated each round (round 0 = warm-up w0)
suite=$1 state=$2 a=$3 b=$4; shift 4; sides=("$@"); n=${#sides[@]}
mkdir -p /home/user/w/out/$suite-$state
for ((r=a; r<=b; r++)); do k=$(( r % n )); lab=r$r; [ $r = 0 ] && lab=w0
  for ((i=0; i<n; i++)); do bash /home/user/w/scripts/ph.sh $suite $state ${sides[$(( (i+k) % n ))]} $lab 2>&1 | tee -a /home/user/w/out/$suite-$state/rounds.log; done
done
echo ROUNDS-DONE $suite $state $a $b
