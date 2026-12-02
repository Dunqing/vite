# rounds.sh <suite> <first> <last> sides...: side order rotated each round
s=$1 a=$2 b=$3; shift 3; sides=("$@")
cd /home/user/w
for ((r=a; r<=b; r++)); do
  n=${#sides[@]}; k=$(( r % n ))
  for ((i=0; i<n; i++)); do side=${sides[$(( (i+k) % n ))]}; bash ph.sh $s $side r$r; done
done
echo ROUNDS-DONE $s $a $b
