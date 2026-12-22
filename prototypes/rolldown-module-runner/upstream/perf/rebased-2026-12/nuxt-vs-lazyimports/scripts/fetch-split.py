# fetch-split.py <L dir>: each module request split into request delivery, server time and response delivery (one monotonic clock)
import json,glob,sys,statistics as st
Q=sys.argv[1]; K={'rolldownRunnerEntry':'entry','rolldownRunnerPatch':'patch','fetchModuleGraph':'graph'}
for d in ('Nsrv1','Nsrv2','Vsrv1','Vsrv2','Ncpu','Vcpu'):
  M=json.load(open(f'{Q}/{d}/main.json')); T={'test':[0]*5,'setup':[0]*5}; n=0; miss=0; srv=[]; marks=[0]*3
  for f in glob.glob(f'{Q}/{d}/w-*'):
    r=json.load(open(f))
    if 'end' not in r['marks']: continue
    n+=1; m=r['marks']; marks[0]+=m['collect']-m['start']; marks[1]+=m['end']-m['collect']
    for q in r['req']:
      if q[0] not in K: continue
      c=[e for e in M if e[0]==K[q[0]] and q[1]<=e[2] and e[3]<=q[2]]
      ph='setup' if q[1]<m['collect'] else 'test'
      if not c: miss+=1; continue
      # several clients can overlap: take the entry of this file
      own=[e for e in c if e[1] and (e[1] in r['file'] or 'setup' in e[1])] or c
      own=[e for e in own if ('setup-env' in e[1])==(ph=='setup')] or own
      e=min(own,key=lambda e:(q[2]-q[1])-(e[3]-e[2]))
      t=T[ph]; t[0]+=q[2]-q[1]; t[1]+=e[2]-q[1]; t[2]+=e[3]-e[2]; t[3]+=q[2]-e[3]; t[4]+=1
      if ph=='test': srv.append(e[3]-e[2])
  print(d,'files',n,'unmatched',miss,'load %.1f'%(sum(marks)/n),'server median %.1f p90 %.1f'%(st.median(srv),sorted(srv)[int(len(srv)*.9)]))
  for ph,t in T.items(): print('   %-5s total %.1f = request %.1f + server %.1f + response %.1f  (%.2f requests)'%(ph,*[x/n for x in t]))
