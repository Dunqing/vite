# variants.py <dir> <tag> [base]: ms per file by phase, and paired difference in load against the base variant
import json,glob,re,sys,statistics as st
d,tag=sys.argv[1:3]; base=sys.argv[3] if len(sys.argv)>3 else 'V'; D={}
for f in glob.glob(f'{d}/{tag}*.json'):
  m=re.match(rf'{tag}(\d+)-(\w+)-[CNV]\.json$',f.split('/')[-1])
  if m:
    j=json.load(open(f)); D.setdefault(m[2],{})[int(m[1])]=j['total']
print('variant n | fetch wait  import  setup | load | load - %s (SE)'%base)
for v,R in sorted(D.items()):
  g=lambda k:st.mean(x[k] for x in R.values())/306
  df=[(R[r]['load']-D[base][r]['load'])/306 for r in R if r in D[base]]
  print(f"{v:4}{len(R):3} | {g('transform'):6.1f} {g('import'):6.1f} {g('setup'):6.1f} | {g('load'):6.1f} | {st.mean(df):+6.1f} ({(st.stdev(df)/len(df)**.5 if len(df)>1 else 0):.1f})")
