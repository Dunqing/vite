# link.sh <A|A2|B|orig>: point the project's pnpm-resolved Vite package(s) at a side's build
set -euo pipefail
APP=/home/user/tanstack/tanstack.com
case $1 in A) t=/home/user/vite-a;; A2) t=/home/user/vite-a2;; B) t=/home/user/vite-p;; orig) t=;; *) exit 2;; esac
shopt -s nullglob
dirs=("$APP"/node_modules/.pnpm/vite@*/node_modules)
[ ${#dirs[@]} -ge 1 ] || exit 1
for dir in "${dirs[@]}"; do d=$dir/vite
  if [ -z "$t" ]; then
    if [ -d "$d.orig" ]; then [ ! -L "$d" ] || unlink "$d"; mv "$d.orig" "$d"; fi
  else
    if [ ! -e "$d.orig" ]; then [ -d "$d" ] && [ ! -L "$d" ] || exit 1; mv "$d" "$d.orig"; fi
    [ ! -L "$d" ] || unlink "$d"; ln -s "$t/packages/vite" "$d"
  fi
done
