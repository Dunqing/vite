# link.sh <app> <A|A2|B|C|N|orig>: point every pnpm-resolved Vite of the app at a side's build
set -euo pipefail
app=$1; declare -A D=([A]=vite-a [A2]=vite-a2 [B]=vite [C]=vite-c [N]=vite-cn)
shopt -s nullglob
for d in $app/node_modules/.pnpm/vite@*/node_modules/vite; do
  if [ $2 = orig ]; then [ -d $d.orig ] && { unlink $d; mv $d.orig $d; }; continue; fi
  [ -e $d.orig ] || mv $d $d.orig
  ln -sfn /home/claude/${D[$2]}/packages/vite $d
done
