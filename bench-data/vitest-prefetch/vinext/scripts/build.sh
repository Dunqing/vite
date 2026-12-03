set -e
d=$1; cd $d && pnpm install --frozen-lockfile > /home/user/w/build-$(basename $d).log 2>&1
cd packages/vite && ../../node_modules/.bin/rolldown --config rolldown.config.ts >> /home/user/w/build-$(basename $d).log 2>&1
echo BUILT $d
