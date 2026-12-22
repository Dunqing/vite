# clear.sh <side> <project name>: cold state = no fs module cache, no Vite cacheDir, no image cache
W=/home/user/w; side=$1 n=$2
rm -rf $W/fsmc/$side/$n $W/app/node_modules/.vite* $W/app/node_modules/.vitest* $W/app/node_modules/.cache \
  $W/app/{apps,packages}/*/node_modules/{.vite,.vite-temp,.vitest-cache,.cache}
