. /home/user/w/scripts/prof.sh; export MW=4; fl=$(tr '\n' ' ' < $S/nuxt-timed-files.txt); P="--require $W/scripts/load-preload.cjs"
one(){ local s=$1 d=$2; shift 2; rm -rf $Q/L/$d; mkdir -p $Q/L/$d; env "$@" NODE_OPTIONS="$P" LOAD_DIR=$Q/L/$d bash -c ". $W/scripts/prof.sh; MW=4 go $s L-$d $fl"; }
one N Nsrv1 LOAD_MODE=srv; one V Vsrv1 LOAD_MODE=srv; one V Vsrv2 LOAD_MODE=srv; one N Nsrv2 LOAD_MODE=srv
one N Ncpu LOAD_MODE=cpu MAIN_CPU=1; one V Vcpu LOAD_MODE=cpu MAIN_CPU=1
FULL=1 TAG=e bash $W/scripts/variants.sh 3 V Ve
