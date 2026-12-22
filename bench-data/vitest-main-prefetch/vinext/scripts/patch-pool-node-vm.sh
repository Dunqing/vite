#!/bin/bash
# Vitest main (22942f4fc) statically imports `measureMemory` from node:vm in its worker init; the
# node:vm shim of @cloudflare/vitest-plugin 1.9.2 (also 1.13.2) doesn't export it, so no worker starts.
# The function is only called by the vm pools' memory limit, so a stub is enough. Same file on every side.
f=$(readlink -f /home/user/w/saas/node_modules/@cloudflare/vitest-plugin)/dist/worker/node/vm.mjs
grep -q measureMemory $f && exit 0
{ cat $f | grep -v '^//# sourceMappingURL'; echo 'export function measureMemory() { return Promise.reject(new Error("vm.measureMemory is not available in workerd")); }'; } > $f.new
rm $f; mv $f.new $f
