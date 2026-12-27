import json,re
R='/Users/joshua/orca/workspaces/01AskBible/cory/'
S='/Users/joshua/Desktop/APP/圣经项目/01AskBible/public/scripture/cuv-simp/'
pk=json.load(open(R+'public/data/home-prayer-pools/home-golden-v2/pack-zh-CN.json'))['verses']
names={}
for k,_,ref,_ in pk:
    names[k.split('.')[0]]=re.match(r'(.+?) \d',ref).group(1)
D='零一二三四五六七八九'
def cn(n):
    if n<10:return D[n]
    if n<20:return '十'+(D[n%10] if n%10 else '')
    if n<100:return D[n//10]+'十'+(D[n%10] if n%10 else '')
    h=n//100;r=n%100
    s=D[h]+'百'
    if r==0:return s
    if r<10:return s+'零'+D[r]
    return s+(D[r//10] if r>=20 or True else '')+('十'+(D[r%10] if r%10 else '') if r>=10 else '')
# 修正 100-199 的写法：一百一十 → 一百一十, 一百二十三
def cn2(n):
    if n<100:return cn(n)
    h,r=divmod(n,100); s=D[h]+'百'
    if r==0:return s
    if r<10:return s+'零'+D[r]
    t=r//10;o=r%10
    return s+D[t]+'十'+(D[o] if o else '')
cache={}
def vt(b,c,v):
    if b not in cache: cache[b]=json.load(open(S+b+'.json'))['c']
    row=cache[b][str(c)][v-1];t=row['t'] if isinstance(row,dict) else row
    return re.sub(r'^（[^）]*）|〔[^〕]*〕','',t).replace('\n','').strip()
def ref(b,c,v):
    return f"{names[b]}{cn2(c)}{'篇' if b=='PSA' else '章'}{cn2(v)}节。"
fast=json.load(open('fast.json'))['zh-CN']['fast']
jobs=[]
for k,*_ in fast:
    b,c,v=k.split('.');c=int(c);v=int(v)
    jobs.append({'out':f'{b}-{c}-{v}','parts':[vt(b,c,v)],'ref':ref(b,c,v),'kind':'fast'})
for k in ['MAT.8.3','ROM.13.10']:
    b,c,v=k.split('.');c=int(c);v=int(v)
    jobs.append({'out':f'{b}-{c}-{v}','parts':[vt(b,c,v)],'ref':ref(b,c,v),'kind':'old'})
for key in open('redo-zh.txt').read().split():
    f,l=key.split('-');b,c,a=f.split('.');e=int(l.split('.')[2])
    jobs.append({'out':f'{b}-{c}-{a}-{e}','parts':[vt(b,int(c),v) for v in range(int(a),e+1)],'ref':'','kind':'merged'})
json.dump(jobs,open('jobs-zh.json','w'),ensure_ascii=False)
import collections;print(collections.Counter(j['kind'] for j in jobs));print(jobs[0],jobs[-1]);print(ref('PSA',119,142),ref('JHN',3,16),ref('PSA',23,1))
