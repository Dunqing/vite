# extra cold-only rounds r6..r10, same rotation as rounds.sh
sides=(A A2 B)
for r in 6 7 8 9 10; do k=$(( r % 3 )); for ((i=0; i<3; i++)); do bash /home/user/w/scripts/ph.sh cold ${sides[$(( (i+k) % 3 ))]} r$r; done; done
echo EXTRA-DONE
