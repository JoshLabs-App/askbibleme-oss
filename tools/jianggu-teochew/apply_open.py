#!/usr/bin/env python3
"""apply_open.py <ID> [方案目录] [--go]：把方案里的新卷首开场套进 草稿 / G稿 / 潮语全本稿（改前原文件备份到各目录的 _作者改前备份1224/）。默认只演练。"""
import sys,os,re,json,glob,shutil
sys.path.insert(0,os.path.dirname(os.path.abspath(__file__)))
from open_lib import *
b=sys.argv[1];D=sys.argv[2] if len(sys.argv)>2 and not sys.argv[2].startswith('--') else '/tmp/open-new';go='--go' in sys.argv
j=json.load(open(f'{D}/{b}.json',encoding='utf-8'))
if j['problems'] or j.get('teo_problems') or not j.get('teo'): print(b,'方案有问题，跳过',j['problems'],j.get('teo_problems'));sys.exit(1)
old,new,teo=j['old'],j['new'],j['teo']
def bak(f):
    d=os.path.join(os.path.dirname(f),'_作者改前备份1224');os.makedirs(d,exist_ok=True)
    t=os.path.join(d,os.path.basename(f))
    if not os.path.exists(t): shutil.copy2(f,t)
res=[]
# 1 草稿
f,L,(s,e)=draft_lines(b)
assert L[s:e]==old,'草稿与方案的老稿不一致'
blank=any(x=='' for x in old)
newd=[]
for x in new:
    newd.append(x)
    if blank: newd.append('')
if blank: newd=newd[:-1] if old[-1]!='' else newd
L2=L[:s]+newd+L[e:]
if go: bak(f);open(f,'w',encoding='utf-8').write('\n'.join(L2))
res.append('草稿')
# 2 G稿
g=glob.glob(f'{SOLO}/G稿/{b}1-*.md')
if g:
    g=g[0];G=open(g,encoding='utf-8').read().split('\n');so=[strip(x) for x in old if x.strip()];k=None;endi=None
    for i in range(len(G)):
        if G[i]!=so[0]: continue
        m=0;j2=i
        while j2<len(G) and m<len(so):
            if G[j2].strip()=='' : j2+=1;continue
            if G[j2]!=so[m]: break
            m+=1;j2+=1
        if m==len(so): k=i;endi=j2;break
    if k is None: res.append('G稿:未对上(需手改)')
    else:
        sep=[''] if (k+1<len(G) and G[k+1]=='') else []
        body=[]
        for x in new:
            body.append(strip(x)); body+=sep
        if sep: body=body[:-1]
        G2=G[:k]+body+G[endi:]
        if go: bak(g);open(g,'w',encoding='utf-8').write('\n'.join(G2))
        res.append('G稿')
else: res.append('G稿:无')
# 3 潮语
t=glob.glob(f'{TEO}/{b}1-*.txt')
if t:
    t=t[0];T=open(t,encoding='utf-8').read().split('\n');so=[strip(x) for x in old if x.strip()];k=None
    for i in range(len(T)):
        if len(T)>=i+len(so) and all(T[i+m].split('|')[2:3]==[so[m]] for m in range(len(so))): k=i;break
    if k is None: res.append('潮语:未对上(需手改)')
    else:
        rows=T[k:k+len(so)];sec=rows[0].split('|')[0];spd=rows[0].split('|')[4]
        def pz(x):
            m=re.search(r'\|([0-9.]+)\}$',x);return m.group(1) if m else '1.0'
        nr=[]
        for i,(nl,tl) in enumerate(zip(new,teo)):
            p='1.4' if i==len(new)-1 else '1.0'
            nr.append('|'.join([sec,tl,strip(nl),p,spd]))
        T2=T[:k]+nr+T[k+len(so):]
        if go: bak(t);open(t,'w',encoding='utf-8').write('\n'.join(T2))
        res.append('潮语')
else: res.append('潮语:无')
print(b,'已改' if go else '演练',res)
