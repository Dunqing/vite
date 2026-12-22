# rounds.sh <project> <suite> <state> <first> <last> sides...: side order rotates; round 0 is a discarded warm-up
p=$1 s=$2 st=$3 a=$4 b=$5; shift 5; S=("$@"); n=${#S[@]}
for ((r=a;r<=b;r++)); do for ((i=0;i<n;i++)); do python3 /home/claude/h/run.py $p $s $st ${S[$(((i+r)%n))]} r$r || exit 1; done; done
