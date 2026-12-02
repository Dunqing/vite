set -x
W=/home/user/w
cd /home/user/native-dom && git fetch -q --depth 1 origin main && git worktree add -q /home/user/nd-main FETCH_HEAD && git -C /home/user/nd-main log -1 --format='%H %s'
(cd /home/user/nd-main && setup-repo /home/user/nd-main) > $W/logs/nd-setup.log 2>&1; echo "nd setup $?"
(cd /home/user/nd-main/packages/native-core && pnpm exec napi build --platform --release --features layout) > $W/logs/nd-build.log 2>&1; echo "nd napi $?"
(cd /home/user/nd-main && pnpm -r --filter @native-dom/runtime --filter @native-dom/vitest build) > $W/logs/nd-js.log 2>&1; echo "nd js $?"
ls -la /home/user/nd-main/packages/native-core/*.node
cd $W
for p in base-ui-solid:ZerNico/base-ui-solid:7110af2ca04074ad4c8339e49ce46c89a78260b8 vueuse:vueuse/vueuse:6680e578f1499c2071dcbf2c8e94dd0aa235745c; do
  IFS=: read n r c <<<"$p"
  git init -q $n && (cd $n && git fetch -q --depth 1 https://github.com/$r $c && git checkout -q FETCH_HEAD) || echo CLONE-FAIL $n
done
export CI=true COREPACK_ENABLE_DOWNLOAD_PROMPT=0
for p in base-ui-solid vueuse; do (cd $p && corepack pnpm install --frozen-lockfile) > logs/install-$p.log 2>&1; echo "$p exit $?"; done
echo SETUP-DONE
