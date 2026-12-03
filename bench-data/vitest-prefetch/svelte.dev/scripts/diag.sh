# diag.sh: one-off check that the prefetch runs (not part of the measured runs).
# Temporarily counts prefetches and fetchModule calls in vite-B's module-runner.js,
# runs B with and without the Vitest passthrough patch, then restores the file.
W=/home/user/w; S=$W/scripts; out=$W/out/diag; mkdir -p $out; export PATH=/opt/node24/bin:$PATH
f=$W/vite-B/packages/vite/dist/node/module-runner.js; sum0=$(sha256sum < $f); cp $f $out/module-runner.js.bak
node -e '
const fs=require("fs"),f=process.argv[1];let s=fs.readFileSync(f,"utf8")
const hook=(k)=>`process.getBuiltinModule("fs").appendFileSync(process.env.PF_DIAG_OUT, process.pid + " ${k}\\n")`
s=s.replace(`(this.debug?.("[module runner] prefetching", url),`,`(${hook("pf")}, this.debug?.("[module runner] prefetching", url),`)
s=s.replace(`await this.transport.invoke("fetchModule", [`,`await (${hook("fetch")}, this.transport).invoke("fetchModule", [`)
if((s.match(/PF_DIAG_OUT/g)||[]).length!==2) throw new Error("inject failed")
fs.writeFileSync(f,s)' $f || exit 1
bash $S/link.sh B
one() { # <tag> <patched 0|1> <extra args>
  while read V; do node $S/patch-vitest4-static-imports.mjs $V --revert >/dev/null; [ $2 = 1 ] && node $S/patch-vitest4-static-imports.mjs $V >/dev/null; done < $W/vitest-dirs.txt
  for p in apps/svelte.dev packages/repl packages/site-kit; do n=$(basename $p); rm -f $out/$1-$n.jsonl; touch $out/$1-$n.jsonl
    (cd $W/app/$p && PF_DIAG_OUT=$out/$1-$n.jsonl ./node_modules/.bin/vitest run $3 --reporter=dot > $out/$1-$n.log 2>&1)
    node -e 'const l=require("fs").readFileSync(process.argv[1],"utf8").trim().split("\n").map(x=>x.split(" "));console.log(process.argv[2],process.argv[3],"processes",new Set(l.map(x=>x[0])).size,"prefetches",l.filter(x=>x[1]=="pf").length,"fetchModule calls",l.filter(x=>x[1]=="fetch").length)' $out/$1-$n.jsonl $1 $n
  done; }
one nocache-patched 1 ""
one nocache-unpatched 0 ""
rm -rf $W/fsmc-diag
one warm-fill-patched 1 "--experimental.fsModuleCache --experimental.fsModuleCachePath=$W/fsmc-diag"
one warm-patched 1 "--experimental.fsModuleCache --experimental.fsModuleCachePath=$W/fsmc-diag"
one warm-unpatched 0 "--experimental.fsModuleCache --experimental.fsModuleCachePath=$W/fsmc-diag-unpatched"
while read V; do node $S/patch-vitest4-static-imports.mjs $V --revert >/dev/null; done < $W/vitest-dirs.txt
cp $out/module-runner.js.bak $f; [ "$(sha256sum < $f)" = "$sum0" ] && echo RESTORED-OK || echo RESTORE-MISMATCH
rm $out/module-runner.js.bak
