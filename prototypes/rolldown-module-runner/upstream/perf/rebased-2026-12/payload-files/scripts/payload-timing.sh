# all timing of the two fixes, counts fixed before any result was seen; one run at a time. The full suite: payload-timing-full.sh
export NEW_SHA=61f68d34 OUT0=/home/user/w/out/payload-files; cd /home/user/w/scripts; rm -rf $OUT0
OUT=$OUT0/svelte VARIANTS="B F L N C V" bash payload-rounds.sh svelte 12
OUT=$OUT0/load EXTRA="-t zzz_no_such_test" VARIANTS="B F L N" bash payload-rounds.sh nuxt 12
OUT=$OUT0/stack NUXT_FILES=/home/user/w/scripts/nuxt-stack-short.txt VARIANTS="B F L N" bash payload-rounds.sh nuxt 12
