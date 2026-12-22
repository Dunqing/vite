import json,sys,collections
Q=sys.argv[1]; R={}
for d in('Ncpu','Vcpu'):
  p=json.load(open(f'{Q}/{d}/main.cpuprofile')); N={x['id']:x for x in p['nodes']}; T=collections.Counter()
  for s,dt in zip(p['samples'],p['timeDeltas']):
    c=N[s]['callFrame']; T[c['functionName']+' '+c['url'].split('/')[-1][:36]]+=dt/1000/306
  R[d]=T; print(d,'busy ms/file %.1f'%(sum(T.values())-T['(idle) ']),'idle %.1f'%T['(idle) '])
a,b=R['Ncpu'],R['Vcpu']
for k in sorted(set(a)|set(b),key=lambda k:-abs(a[k]-b[k]))[:22]: print(f'{k:60}{a[k]:7.1f}{b[k]:7.1f}')
