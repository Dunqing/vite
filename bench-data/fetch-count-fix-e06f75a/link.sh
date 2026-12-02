#!/bin/bash
# usage: link.sh <A|A2|B|C|orig>  -- point the app's resolved vite dirs at a build
set -e
P=/home/user/apps/svelte.dev/node_modules/.pnpm
case $1 in A) T=/home/user/vite-main/packages/vite;; A2) T=/home/user/vite-main2/packages/vite;; B) T=/home/user/vite-bb/packages/vite;; C) T=/home/user/vite/packages/vite;; E) T=/home/user/vite-e06/packages/vite;; F) T=/home/user/vite-e06fix/packages/vite;; orig) T=;; *) exit 1;; esac
for d in vite@8.4.0_@types+node@22.20.7_esbuild@0.28.2 vite@8.4.0_@types+node@26.6.11_esbuild@0.28.2; do
  [ -e $P/$d/node_modules/vite.orig ] || mv $P/$d/node_modules/vite $P/$d/node_modules/vite.orig
  rm -f $P/$d/node_modules/vite
  if [ -n "$T" ]; then ln -s $T $P/$d/node_modules/vite; else ln -s $P/$d/node_modules/vite.orig $P/$d/node_modules/vite; fi
done
