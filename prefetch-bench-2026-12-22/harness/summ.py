import json, statistics as st, collections, random, sys
random.seed(1)
R = [json.loads(l) for l in open('/home/user/bench/out/results.jsonl')]
g = collections.defaultdict(dict)
for r in R:
    if r['label'] != 'r0': g[r['suite'], r['state']].setdefault(r['label'], {})[r['side']] = r
def gm(v): return st.geometric_mean(v)
def ci(v):
    b = sorted(gm(random.choices(v, k=len(v))) for _ in range(4000)); return b[100], b[3899]
print('ratio = side / mean(A, A2) in the same round, geometric mean [bootstrap 95%]; noise = A2/A, geometric mean and per-round range')
for k in sorted(g):
    rs = [x for x in g[k].values() if 'A2' in x and 'B' in x]
    print(f"\n## {k[0]} {k[1]}  rounds={len(rs)}")
    for m in ('wall', 'cpu'):
        base = st.mean(x[s][m] for x in rs for s in ('A', 'A2'))
        n = [x['A2'][m] / x['A'][m] for x in rs]
        line = f"  {m}: base {base:.2f}s | A2/A {gm(n):.3f} ({min(n):.3f}-{max(n):.3f})"
        for s in 'BDN':
            v = [x[s][m] / st.mean((x['A'][m], x['A2'][m])) for x in rs if s in x]
            if v:
                l, h = ci(v); w = sum(x[s][m] < min(x['A'][m], x['A2'][m]) for x in rs if s in x)
                line += f" | {s} {gm(v):.3f} [{l:.3f},{h:.3f}] below both bases {w}/{len(v)}"
        print(line)
    c = collections.Counter((s, str(x[s]['exit']), str(x[s]['tests']), str(x[s]['files']), str(sorted(set(x[s]['failed'])))) for x in rs for s in x)
    u = {t[1:] for t in c}
    print('  results identical on all sides:', len(u) == 1, *(list(u)[0][:3] if len(u) == 1 else [f'\n    {t} x{n}' for t, n in c.items()]))
