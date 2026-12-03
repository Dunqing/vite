#!/bin/bash
# build.sh <worktree>: install and build packages/vite
set -e
cd "$1"
pnpm install --frozen-lockfile > ../$(basename $1)-install.log 2>&1
cd packages/vite
../../node_modules/.bin/rolldown --config rolldown.config.ts > ../../../$(basename $1)-build.log 2>&1
