import json,sys,collections
c=collections.Counter()
for l in open(sys.argv[1]):
    try:d=json.loads(l)
    except Exception: c['bad']+=1; continue
    c[(d['state'],'inv' if d['inv'] else 'keep','mock' if d['mock'] else 'real', 'orig' if '_vitest_original' in d['url'] else 'plain')]+=1
print(sys.argv[2:],dict(c))
