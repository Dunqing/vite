# the full nuxt suite, 12 rounds, after payload-timing.sh
export NEW_SHA=61f68d34 OUT0=/home/user/w/out/payload-files; cd /home/user/w/scripts; rm -rf $OUT0/full
OUT=$OUT0/full VARIANTS="B N C V" bash payload-rounds.sh nuxt 12
