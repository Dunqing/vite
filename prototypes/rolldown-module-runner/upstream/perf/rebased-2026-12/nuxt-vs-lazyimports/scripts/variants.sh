# variants.sh <rounds> <variants...>: nuxt's 306 files, load only (-t matches no test), 4 workers, order rotated per round
. /home/user/w/scripts/prof.sh; R=$1; shift; export MW=4; mkdir -p $Q/var; O=$Q; Q=$Q/var
fl=$(tr '\n' ' ' < $S/nuxt-timed-files.txt); vs=("$@"); n=${#vs[@]}
EXTRA=""; [ -n "$FULL" ] || EXTRA="-t zzz_no_such_test"
for ((r=0;r<R;r++)); do for ((i=0;i<n;i++)); do v=${vs[$(((i+r)%n))]}; t=${TAG:-l}$r-$v
 case $v in V) go V $t $fl;; Ve) V_EAGER=1 V_NOPROV=1 go V $t $fl;; Vs) V_EAGER=1 go V $t $fl;; Vp) V_NOPROV=1 go V $t $fl;; N) go N $t $fl;; Nf) N_FILE=1 go N $t $fl;; Nl) LZ=1 go Nlazy $t $fl;; N0) go Nlazy $t $fl;; Nm) N_NOMAP=1 go N $t $fl;; C) go C $t $fl;; *) echo "no variant $v"; exit 1;; esac
done; done
