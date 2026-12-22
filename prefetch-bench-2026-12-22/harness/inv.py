"""inv.py on|off : log when a fetch result replaces or invalidates a module the runner already holds"""
import sys
for s in sys.argv[2]:
    f=f'/home/user/bench/vite-{s}/packages/vite/dist/node/module-runner.js'; o=open(f).read()
    k='return "invalidate" in fetchedModule && fetchedModule.invalidate && ('
    p='''return ((module.meta || module.promise || module.exports) && globalThis.process?.env?.INVLOG && process.getBuiltinModule("node:fs").appendFileSync(process.env.INVLOG, JSON.stringify({ id: module.id, url, inv: !!fetchedModule.invalidate, cached: isCached, state: module.evaluated ? "evaluated" : module.promise ? "evaluating" : module.meta ? "loaded" : "other", old: module.meta?.code?.length, new: fetchedModule.code?.length, mock: "mockedModule" in fetchedModule, pid: process.pid }) + "\\n")), "invalidate" in fetchedModule && fetchedModule.invalidate && ('''
    if sys.argv[1]=='on': assert o.count(k)==1; n=o.replace(k,p)
    else: assert o.count(p)==1; n=o.replace(p,k)
    open(f,'w').write(n)
