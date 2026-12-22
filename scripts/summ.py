import json,glob,statistics as S,random,os
random.seed(1)
def ci(x):
    b=sorted(S.mean(random.choices(x,k=len(x))) for _ in range(4000)); return b[100],b[3899]
for f in sorted(glob.glob('/home/claude/h/out/*/results.jsonl')):
    R={}
    for l in open(f):
        r=json.loads(l)
        if r['label']!='r0': R.setdefault(r['label'],{})[r['side']]=r
    sides=[s for s in ['A2','B','C','N'] if any(s in x for x in R.values())]
    print('\n##',os.path.basename(os.path.dirname(f)),len(R),'rounds; A wall',round(S.mean(x['A']['wall'] for x in R.values() if 'A' in x),2),'cpu',round(S.mean(x['A']['cpu'] for x in R.values() if 'A' in x),1))
    print('tests:',{(s,' / '.join(q['tests'] for q in x[s]['runs'])) for x in R.values() for s in x})
    for s in sides:
        for m in('wall','cpu'):
            q=[x[s][m]/x['A'][m] for x in R.values() if s in x and 'A' in x]
            if len(q)>1: print(s,m,'mean %.3f median %.3f range %.3f-%.3f 95%%CI %.3f-%.3f'%(S.mean(q),S.median(q),min(q),max(q),*ci(q)))
