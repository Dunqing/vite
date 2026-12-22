# count-prefetch.sh on|off: swap B's dist/node/module-runner.js for a copy that counts prefetches
# (globalThis.__benchPrefetchIssued, __benchPrefetchUsed). Verification runs only.
f=/home/user/vite-b/packages/vite/dist/node/module-runner.js
if [ "$1" = on ]; then
  [ -e $f.cnt-orig ] || cp $f $f.cnt-orig
  sed -e 's|(this.debug?.("\[module runner\] prefetching", url), |(globalThis.__benchPrefetchIssued = (globalThis.__benchPrefetchIssued ?? 0) + 1, this.debug?.("[module runner] prefetching", url), |' \
      -e 's|if (mod?.meta \&\& this.evaluatedModules.getModuleByUrl(url) === mod) return mod;|if (mod?.meta \&\& this.evaluatedModules.getModuleByUrl(url) === mod) return globalThis.__benchPrefetchUsed = (globalThis.__benchPrefetchUsed ?? 0) + 1, mod;|' $f.cnt-orig > $f
  grep -o "__benchPrefetch[A-Za-z]*" $f | sort | uniq -c
else
  [ -e $f.cnt-orig ] && mv $f.cnt-orig $f; grep -c "__benchPrefetch" $f
fi
