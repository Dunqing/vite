# run.py <project> <suite> <cold|warm> <side> <label>: one Vitest run, wall and CPU (user+sys of all
# waited-for children) appended to out/<project>-<suite>-<state>/results.jsonl
# A, A2: Vite main (two builds); B: prefetch + Vitest staticImports passthrough
# C: vite#23822 ported to main; N: C with its HMR gate removed (both on stock Vitest)
import sys,os,json,re,time,subprocess,resource,glob
P='/home/claude/proj/';H='/home/claude/h/'
N22=os.path.dirname(os.path.realpath('/opt/node22/bin/node')); N24='/home/claude/node24/node_modules/.bin'
VC='vitest run --reporter=dot'
# project: app root, node dir, {suite: [(cwd, args)]}
CFG={
 'svelte.dev':(N24,{'all':[('apps/svelte.dev',''),('packages/repl',''),('packages/site-kit','')]}),
 'elk':(N22,{'all':[('','')]}),
 'react-router':(N24,{'all':[('','')]}),
 'tanstack':(N22,{'chat':[('','--config vitest.chat.config.ts')]}),
 'vinext':(N22,{'unit':[('','--config vitest.unit.config.ts')],'integration':[('','--config vitest.integration.config.ts')]}),
}
DIR={'A':'vite-a','A2':'vite-a2','B':'vite','C':'vite-c','N':'vite-cn'}
proj,suite,state,side,label=sys.argv[1:6]
node,suites=CFG[proj]; app=P+proj; vite=f'/home/claude/{DIR[side]}/packages/vite'
out=f'{H}out/{proj}-{suite}-{state}'; os.makedirs(out,exist_ok=True)
sh=lambda c,**k:subprocess.run(c,shell=True,check=True,capture_output=True,text=True,**k).stdout
vts={os.path.realpath(d) for d in glob.glob(app+'/node_modules/.pnpm/vitest@*/node_modules/vitest')}
for v in vts:
    sh(f'node {H}patch-vitest4-static-imports.mjs {v} --revert')
    if side=='B': sh(f'node {H}patch-vitest4-static-imports.mjs {v}')
sh(f'bash {H}link.sh {app} {side}')
# @cloudflare/vite-plugin bundles its own copy of the module runner into workerd: use this side's
cf=glob.glob(app+'/node_modules/.pnpm/@cloudflare+vite-plugin@*/node_modules/@cloudflare/vite-plugin/dist/workers/runner-worker/module-runner.js')
for f in cf:
    if not os.path.exists(f+'.orig'): os.rename(f,f+'.orig')
    if os.path.lexists(f): os.remove(f)
    sh(f'cp {H}mr/{side}.js {f}')
runner=open(vite+'/dist/node/module-runner.js').read()
pf=runner.count('prefetchImports'); assert (pf>0)==(side in 'BCN'),(side,pf)
env=dict(os.environ,PATH=node+':'+os.environ['PATH'],DO_NOT_TRACK='1',NX_NO_CLOUD='true',NUXT_TELEMETRY_DISABLED='1',ASTRO_TELEMETRY_DISABLED='1',WRANGLER_SEND_METRICS='false',CI='')
if suite=='integration': env['CLOUDFLARE_VITE_FORCE_LOCAL']='true'
for k in list(env):
    if 'proxy' in k.lower() and proj=='vinext': env.pop(k)
if os.environ.get('PF_COUNT'): env['PF_DIAG_OUT']=os.environ['PF_COUNT']
wall=cpu=0;res=[]
for i,(cwd,args) in enumerate(suites[suite]):
    d=os.path.join(app,cwd)
    rv=os.path.realpath(sh('node -p "require.resolve(\'vite/package.json\',{paths:[process.argv[1]]})" '+os.path.realpath(d+'/node_modules/vitest'),env=env).strip())
    assert os.path.dirname(rv)==vite,(rv,vite)
    if state=='warm': args+=f' --experimental.fsModuleCache --experimental.fsModuleCachePath={H}fsmc/{proj}-{suite}-{i}/{side}'
    # dep optimizer cache and Vitest results cache: one dir per side
    vc=d+'/node_modules/.vite'; own=f'{H}vcache/{proj}-{suite}-{state}-{i}/{side}'; os.makedirs(own,exist_ok=True)
    if os.path.islink(vc): os.remove(vc)
    elif os.path.exists(vc): os.rename(vc,vc+'.orig')
    os.symlink(own,vc)
    log=f'{out}/{label}-{side}-{i}.log'; c0=resource.getrusage(resource.RUSAGE_CHILDREN); t=time.time()
    with open(log,'w') as f: rc=subprocess.run(f'timeout 1200 ./node_modules/.bin/{VC} {args}',shell=True,cwd=d,env=env,stdout=f,stderr=subprocess.STDOUT).returncode
    w=time.time()-t; c1=resource.getrusage(resource.RUSAGE_CHILDREN); u=c1.ru_utime+c1.ru_stime-c0.ru_utime-c0.ru_stime
    txt=re.sub(r'\x1b\[[0-9;]*m','',open(log).read()); g=lambda k:(re.findall(rf'^ +{k} +(.*)$',txt,re.M) or [''])[-1]
    wall+=w;cpu+=u;res.append(dict(rc=rc,files=g('Test Files'),tests=g('Tests'),duration=g('Duration')))
r=dict(label=label,side=side,wall=round(wall,3),cpu=round(cpu,2),runs=res,at=time.strftime('%FT%TZ',time.gmtime()))
open(out+'/results.jsonl','a').write(json.dumps(r)+'\n'); print(proj,suite,state,label,side,f'wall {wall:.2f} cpu {cpu:.1f}',' | '.join(f"{x['rc']} {x['tests']}" for x in res),flush=True)
