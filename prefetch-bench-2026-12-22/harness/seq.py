import json,sys,collections
p=collections.defaultdict(list)
for l in open(sys.argv[1]):
    d=json.loads(l)
    p[d['pid'],d['id']].append(f"{'orig' if '_vitest_original' in d['url'] else 'mock' if d['mock'] else 'real'}:{d['state']}:{d.get('old')}>{d.get('new')}")
c=collections.Counter((k[1].split('/node_modules/')[-1][-60:],' | '.join(v)) for k,v in p.items())
for (i,s),n in c.most_common(14): print(n,i,s)
print('real code replaced by a mock before evaluation:',sum(any(':loaded:' in x and x.startswith('mock') and x.split(':')[2].split('>')[0] not in('0','None') for x in v) for v in p.values()))
