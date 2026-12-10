# rounds-nuxt-rr.sh: warm-up r0 + 5 rotated rounds of run-nuxt.sh; every side on the e5bb04d4 release binding except NR (ea1598b8); default (empty) runner entry.
. /home/user/w/scripts/common.sh
export OUT=$W/out/rr-nuxt
run() { local side=$1 b=N2; [ $side = NR ] && b=NR2; BIN=$W/bins/$b.node bash $W/rr/run-nuxt.sh $side $2; }
rounds run ${SIDES:-C C2 V N NR}
