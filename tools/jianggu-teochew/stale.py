import os,glob,json,sys
sys.path.insert(0,'.')
from tc_lib import *
Q=[l.split('\t')[2] for l in open(SOLO+'/work/full/全本队列.tsv',encoding='utf-8').read().splitlines()[1:]]
E=set(json.load(open('queue_order.json')))
st=[];rv=[]
for ch in Q:
    md=find_md(ch)
    if not md: continue
    mt=os.path.getmtime(md)
    t=glob.glob(f'{OUT}/{ch}-*.txt')
    if t and not open(t[0],encoding='utf-8').read(20).startswith('# 旧版') and os.path.getmtime(t[0])<mt: st.append(ch)
    if not t: st.append(ch)
    j=f'rev/{ch}.done'
    if ch in E and os.path.exists(j) and os.path.getmtime(j)<mt-1 and not md.startswith(REPO+'/docs'): rv.append(ch)
print(len(set(st)),len(rv))
json.dump({'tc':sorted(set(st)),'rv':rv},open('stale.json','w'))
