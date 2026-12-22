import json,statistics as st,re,math
O='/home/user/w/out/nuxt-pairs/'
D={}
for i in range(1,13):
  for s in 'CN':
    for f in json.load(open(f'{O}p{i}-{s}.phase.json'))['files']: D.setdefault(f['file'],{}).setdefault(s,{})[i]=f
rows=[]
for f,v in D.items():
  d=[v['N'][i]['tests']-v['C'][i]['tests'] for i in range(1,13)]
  l=[v['N'][i]['load']-v['C'][i]['load'] for i in range(1,13)]
  src=open(f).read()
  rows.append(dict(f=f.split('/w/nuxt/')[1],c=st.mean(v['C'][i]['tests'] for i in range(1,13)),d=st.mean(d),se=st.stdev(d)/12**.5,med=st.median(d),l=st.mean(l),dyn=len(re.findall(r'\bimport\(|importActual|importOriginal|vi\.resetModules',src)),mock=len(re.findall(r'vi\.(do)?[mM]ock\(',src))))
print('median per-file diff',st.median(r['d'] for r in rows),'median of medians',st.median(r['med'] for r in rows))
for lo,hi in((0,50),(50,200),(200,1000),(1000,5000),(5000,1e9)):
  g=[r for r in rows if lo<=r['c']<hi]; print(f'C tests {lo}-{hi}: n {len(g)} sum d {sum(r["d"] for r in g):.0f} mean d {st.mean(r["d"] for r in g):.1f} slower {sum(r["d"]>0 for r in g)} sig+ {sum(r["d"]>2.2*r["se"] for r in g)} sig- {sum(r["d"]<-2.2*r["se"] for r in g)}')
for n,g in(('import() in test file',[r for r in rows if r['dyn']]),('none',[r for r in rows if not r['dyn']])):
  print(n,len(g),'sum d %.0f mean %.1f load d %.1f sig+ %d'%(sum(r['d'] for r in g),st.mean(r['d'] for r in g),st.mean(r['l'] for r in g),sum(r['d']>2.2*r['se'] for r in g)))
print('sum d of sig+',sum(r['d'] for r in rows if r['d']>2.2*r['se']),'sig-',sum(r['d'] for r in rows if r['d']<-2.2*r['se']))
print('sig+ by t:')
for r in sorted(rows,key=lambda r:-r['d']/r['se'])[:30]: print(f"{r['f']:75} C {r['c']:.0f} d {r['d']:+.0f} se {r['se']:.0f} load {r['l']:+.0f} dyn {r['dyn']} mock {r['mock']}")
print('faster:')
for r in sorted(rows,key=lambda r:r['d']/r['se'])[:12]: print(f"{r['f']:75} C {r['c']:.0f} d {r['d']:+.0f} se {r['se']:.0f} load {r['l']:+.0f} dyn {r['dyn']} mock {r['mock']}")
