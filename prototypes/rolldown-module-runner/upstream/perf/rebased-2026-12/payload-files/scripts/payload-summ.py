"""payload-summ.py <dir> [base] [files-list]: mean per variant, and the paired difference to `base` with its standard error.
Rounds r0.. only (warm-up w left out). ms per file for load/tests; projects of one run are added up (memory: the largest)."""
import json, glob, re, sys, statistics as st
d = sys.argv[1]; base = sys.argv[2] if len(sys.argv) > 2 else 'B'
only = set(open(sys.argv[3]).read().split()) if len(sys.argv) > 3 else None
R = {}
for f in glob.glob(f'{d}/r*-*.run.json'):
    r, v, n = re.match(r'r(\d+)-(\w)-(.+)\.run\.json', f.split('/')[-1]).groups()
    x = json.load(open(f)); p = json.load(open(f.replace('.run.json', '.phase.json')))
    fs = [q for q in p['files'] if not only or q['file'].split('/w/nuxt/')[-1] in only]
    o = R.setdefault(v, {}).setdefault(int(r), dict(wall=0, n=0, fetch=0, imp=0, load=0, tests=0, main=0, worker=0, workers=0, disk=0, bad=0))
    o['wall'] += x['wallMs'] / 1000; o['n'] += len(fs); o['bad'] += sum(q['state'] == 'fail' for q in p['files'])
    for k, q in (('fetch', 'transform'), ('imp', 'import'), ('load', 'load'), ('tests', 'tests')): o[k] += sum(y[q] for y in fs)
    for k in ('main', 'worker', 'workers'): o[k] = max(o[k], x[k + 'KB'] / 1024)
    o['disk'] = max(o['disk'], x['diskBytes'] / 1e6)
for v in R.values():
    for o in v.values():
        for k in ('fetch', 'imp', 'load', 'tests'): o[k] /= o['n']
K = ['wall', 'fetch', 'imp', 'load', 'tests', 'main', 'worker', 'workers', 'disk']
print('files', {o['n'] for v in R.values() for o in v.values()}, 'failed files', {v: sum(o['bad'] for o in x.values()) for v, x in R.items()})
print('| | rounds | ' + ' | '.join(['wall s', 'fetch wait ms/file', 'import ms/file', 'load ms/file', 'tests ms/file', 'main MB', 'largest worker MB', 'all workers MB', 'disk MB']) + ' |\n|' + ' --- |' * 11)
order = [v for v in 'BFLNCV' if v in R]
for v in order: print(f'| {v} | {len(R[v])} | ' + ' | '.join(f'{st.mean(o[k] for o in R[v].values()):.1f}' for k in K) + ' |')
for v in order:
    if v == base: continue
    c = []
    for k in K:
        x = [R[v][r][k] - R[base][r][k] for r in R[v] if r in R[base]]; c.append(f'{st.mean(x):+.1f} ± {st.stdev(x) / len(x) ** .5:.1f}')
    print(f'| {v}−{base} | {len(x)} | ' + ' | '.join(c) + ' |')
