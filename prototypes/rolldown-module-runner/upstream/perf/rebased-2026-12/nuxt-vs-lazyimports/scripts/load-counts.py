# load-counts.py <dir with Ncount/ Vcount/>: what each side requests, receives, loads natively and runs, per test file
import json,glob,statistics as st,collections,sys
Q=sys.argv[1].rstrip('/')+'/'; REQ=('rolldownRunnerEntry','rolldownRunnerPatch','fetchModuleGraph','fetch')
D={}
for s in 'NV':
  for f in glob.glob(f'{Q}{s}count/w-*'):
    r=json.load(open(f))
    if 'end' in r['marks']: D.setdefault(r['file'],{})[s]=r
both=[v for v in D.values() if len(v)==2 and 'runner' in v['N']]
print('files on both sides through the runner:',len(both))
G={'native files (file:)':lambda r:len({f for f in r['files'] if f.startswith('file:')}),
 'node: builtins':lambda r:len({f for f in r['files'] if f.startswith('node:')}),
 'module requests':lambda r:sum(q[0] in REQ for q in r['req']),
 'response KB':lambda r:sum(q[3] for q in r['req'] if q[0] in REQ)/1024,
 'of which source maps KB':lambda r:sum(q[4] for q in r['req'])/1024,
 'modules received':lambda r:r['runner']['factories'] if 'runner' in r else sum(q[5] for q in r['req']),
 'modules run':lambda r:r['runner']['run'] if 'runner' in r else (r.get('v') or {}).get('run',0),
 'scripts compiled':lambda r:sum(q[0] in REQ for q in r['req']) if 'runner' in r else (r.get('v') or {}).get('compiled',0),
 'code compiled KB':lambda r:sum(q[3]-q[4] for q in r['req'] if q[0] in REQ)/1024 if 'runner' in r else (r.get('v') or {}).get('codeBytes',0)/1024}
print('| per test file, load window | N mean (median) | V mean (median) |\n| --- | --- | --- |')
for k,g in G.items(): print('|',k,'|',' | '.join('%.1f (%.0f)'%(st.mean(g(v[s]) for v in both),st.median(g(v[s]) for v in both)) for s in 'NV'),'|')
ex=collections.Counter(); 
for v in both:
  for f in {f for f in v['N']['files'] if f.startswith('file:')}-set(v['V']['files']):
    p=f.split('/node_modules/')[-1].split('/'); ex['/'.join(p[:2] if p[0].startswith('@') else p[:1]) if '/node_modules/' in f else f.replace('file:///home/user/w/','')[:60]]+=1
print('native files only N loads, by package (files summed over test files):',ex.most_common(25))
