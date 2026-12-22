# cpu-split.py <L dir> : worker CPU profiles of the load window; self time by owner, mean ms per file
import json,glob,sys,collections
Q=sys.argv[1]
def own(cf,parent):
  u=cf['url']; fn=cf['functionName']
  if fn in('(idle)','(program)','(garbage collector)','(root)'): return fn
  if not u: return parent
  if 'experimental-module-runner' in u or '/rolldown/packages/rolldown/' in u: return 'Rolldown runner'
  if u.startswith('node:internal/modules') or u.startswith('node:internal/source_map') : return 'Node module loader (read, resolve, compile externals)'
  if u.startswith('node:'):
    if 'child_process' in u or 'serdes' in u or u=='node:v8': return 'IPC'
    return parent
  if '/w/vitest/packages/' in u: return 'Vitest: '+('module runner/loader' if any(k in u for k in('runner.BN1','index.D5ky','init.DP')) else 'other')
  if 'module-runner.js' in u: return 'Vite module runner'
  if '__rolldown_hmr_patch' in u or 'rolldown' in u and 'patch' in u: return 'bundled module code'
  if '/node_modules/' in u: return 'external module code'
  if '/w/nuxt/' in u: return 'bundled module code'
  return 'other '+u[:50]
A={}
import os
CNT={}
for s in 'NV':
  for f in glob.glob(f'{Q}/{s}count/w-*'):
    r=json.load(open(f)); CNT.setdefault(r['file'],{})[s]=r
SIZE={k:v['N']['runner']['factories'] for k,v in CNT.items() if 'runner' in v.get('N',{})}
PF={}
for d in('Ncpu','Vcpu'):
  T=collections.Counter(); F=collections.Counter(); n=0
  for f in glob.glob(f'{Q}/{d}/w-*'):
    r=json.load(open(f)); p=r.get('profile')
    if not p: continue
    pf=PF.setdefault(r['file'],{}).setdefault(d,collections.Counter())
    n+=1; N={x['id']:x for x in p['nodes']}; o={}; st=[(p['nodes'][0]['id'],'(root)')]
    while st:
      i,pa=st.pop(); w=own(N[i]['callFrame'],pa); o[i]=w
      st+=[(c,w) for c in N[i].get('children',[])]
    for s,dt in zip(p['samples'],p['timeDeltas']):
      T[o[s]]+=dt/1000; pf[o[s]]+=dt/1000; c=N[s]['callFrame']; F[o[s],c['functionName'],c['url'].split('/')[-1][:40]]+=dt/1000
  A[d]=({k:v/n for k,v in T.items()},{k:v/n for k,v in F.items()}); print(d,n)
(a,fa),(b,fb)=A['Ncpu'],A['Vcpu']
print('| owner | N | V | N−V |\n| --- | --- | --- | --- |')
for k in sorted(set(a)|set(b),key=lambda k:-abs(a.get(k,0)-b.get(k,0))): print(f'| {k} | {a.get(k,0):.1f} | {b.get(k,0):.1f} | {a.get(k,0)-b.get(k,0):+.1f} |')
print('sum',round(sum(a.values()),1),round(sum(b.values()),1))
for k in sorted(set(fa)|set(fb),key=lambda k:-abs(fa.get(k,0)-fb.get(k,0)))[:28]: print(k,round(fa.get(k,0),1),round(fb.get(k,0),1))

print('--- Vitest: other, top'); 
for k in sorted((k for k in set(fa)|set(fb) if k[0]=='Vitest: other'),key=lambda k:-abs(fa.get(k,0)-fb.get(k,0)))[:8]: print(k[1:],round(fa.get(k,0),2),round(fb.get(k,0),2))

def table(name,files):
  files=[f for f in files if len(PF.get(f,{}))==2]
  ks={k for f in files for d in PF[f].values() for k in d if not k.startswith('other')}
  m=lambda d,k:sum(PF[f][d][k] for f in files)/len(files)
  R=sorted(ks,key=lambda k:-abs(m('Ncpu',k)-m('Vcpu',k)))
  nat=lambda s:sum(len({u for u in CNT[f][s]['files'] if u.startswith('file:')}) for f in files)/len(files)
  print(f'{name}: {len(files)} files, native files N {nat("N"):.0f} V {nat("V"):.0f}, modules run N {sum(CNT[f]["N"]["runner"]["run"] for f in files)/len(files):.0f} V {sum((CNT[f]["V"].get("v") or {}).get("run",0) for f in files)/len(files):.0f}')
  for k in R[:7]: print(f'   {k}: {m("Ncpu",k):.1f} vs {m("Vcpu",k):.1f} ({m("Ncpu",k)-m("Vcpu",k):+.1f})')
S=sorted(SIZE,key=SIZE.get)
table('fewer than 20 modules',[f for f in S if SIZE[f]<20]); table('20-79 modules',[f for f in S if 20<=SIZE[f]<80]); table('80 modules or more',[f for f in S if SIZE[f]>=80])
def ph(s):
  D={}
  for r in range(5):
    for x in json.load(open(f'{Q}/../var/x{r}-{s}-{s}.json'))['files']: D[x['file']]=D.get(x['file'],0)+(x['transform']+x['import']+x['setup'])/5
  return D
n,v=ph('N'),ph('V'); G=sorted((f for f in SIZE if f in n),key=lambda f:v[f]-n[f])
for f in G[:12]: print(f'{f[20:]}: {n[f]:.0f} vs {v[f]:.0f}')
table('30 files with the largest gap (mean %.0f ms)'%(sum(n[f]-v[f] for f in G[:30])/30),G[:30])
import statistics as st
d=[(n[f]-v[f],len({u for u in CNT[f]['N']['files'] if u.startswith('file:')})-len({u for u in CNT[f]['V']['files'] if u.startswith('file:')})) for f in G]
print('corr(gap, extra native files) %.2f'%st.correlation([a for a,_ in d],[b for _,b in d]),'| 0 extra:',round(st.mean(a for a,b in d if b<=5),1),sum(b<=5 for _,b in d),'| >20 extra:',round(st.mean(a for a,b in d if b>20),1),sum(b>20 for _,b in d))
