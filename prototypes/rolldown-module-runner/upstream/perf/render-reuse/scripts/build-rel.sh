# build-rel.sh REV NAME: release binding of REV -> /home/user/w/bins/NAME.node (worktree stays on the wip branch afterwards)
set -e; export PATH=/opt/node24/bin:$PATH; cd /home/user/rolldown
cur=$(git branch --show-current); git checkout -q $1
cd packages/rolldown && node_modules/.bin/oxnode ./build-binding.ts --release > /home/user/w/bins/$2.log 2>&1
cp src/rolldown-binding.linux-x64-gnu.node /home/user/w/bins/$2.node
cd /home/user/rolldown && git checkout -q $cur; echo built $2 at $1
