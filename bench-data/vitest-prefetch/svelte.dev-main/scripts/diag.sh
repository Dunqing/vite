# diag.sh: cold then warm run per side with counters (not measured)
W=/home/user/w; S=$W/scripts; out=$W/out/diag; rm -rf $out; mkdir -p $out; export PATH=/opt/node24/bin:$PATH
node $S/diag.mjs on || exit 1
for side in A B; do bash $S/link.sh $side
  for p in apps/svelte.dev packages/repl packages/site-kit; do n=$(basename $p)
    bash $S/clear.sh $side $n
    for state in cold warm; do
      (cd $W/app/$p && PF_DIAG_OUT=$out/$state-$side-$n.log ./node_modules/.bin/vitest run --fsModuleCachePath=$W/fsmc/$side/$n --reporter=dot > $out/$state-$side-$n.out 2>&1)
      node -e '
      const l=require("fs").readFileSync(process.argv[1],"utf8").trim().split("\n").map(x=>x.split(" "))
      const c={};for(const x of l){c[x[1]]=(c[x[1]]??0)+1}
      const snaps=l.filter(x=>x[1]=="snapshot").map(x=>x[2]+"/"+x[3])
      delete c.snapshot
      console.log(process.argv.slice(2).join(" "),JSON.stringify(c),"snapshots(entries/withStaticImports)",snaps.join(" "))' $out/$state-$side-$n.log $state $side $n
    done
  done
done
node $S/diag.mjs off
