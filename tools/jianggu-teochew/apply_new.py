#!/usr/bin/env python3
"""apply_new.py <ID> [目录] [--go]：把 new_intro.py 的新卷首介绍套进 草稿（若有）/ 潮语全本稿 / 仓库 PHM 稿。默认演练。"""
import sys,os,re,json,glob,shutil
sys.path.insert(0,os.path.dirname(os.path.abspath(__file__)))
from open_lib import *
b=sys.argv[1];D=sys.argv[2] if len(sys.argv)>2 and not sys.argv[2].startswith('--') else '/tmp/open-n5';go='--go' in sys.argv
j=json.load(open(f'{D}/{b}.json',encoding='utf-8'))
if j['problems'] or j.get('teo_problems'): print('方案有问题',b);sys.exit(1)
new,teo=j['new'],j['teo']
def bak(f):
    d=os.path.join(os.path.dirname(f),'_作者改前备份1224');os.makedirs(d,exist_ok=True);t=os.path.join(d,os.path.basename(f))
    if not os.path.exists(t): shutil.copy2(f,t)
res=[]
f=f'{SOLO}/草稿/{b}1.txt'
if os.path.exists(f):
    L=open(f,encoding='utf-8').read().split('\n')
    assert not any(MARK in x for x in L),'已有开场'
    h=[i for i,x in enumerate(L[:6]) if x.startswith('## ')]
    at=h[0]+1 if h else [i for i,x in enumerate(L[:4]) if x.startswith('*')][0]+1
    L2=L[:at]+new+L[at:]
    if go: bak(f);open(f,'w',encoding='utf-8').write('\n'.join(L2))
    res.append('草稿')
else:
    md=f'{REPO}/docs/story-scripts/{b}-腓利门书.md' if b=='PHM' else None
    if md and os.path.exists(md):
        M=open(md,encoding='utf-8').read().split('\n');i=M.index('## 背景')
        body=[]
        for x in new: body+=[strip(x),'']
        M2=M[:i+2]+body+M[i+2:]
        if go: bak(md);open(md,'w',encoding='utf-8').write('\n'.join(M2))
        res.append('docs稿')
t=glob.glob(f'{TEO}/{b}1-*.txt')
if t:
    t=t[0];T=open(t,encoding='utf-8').read().split('\n')
    k=[i for i,x in enumerate(T) if x and not x.startswith('#') and x.split('|')[0] not in ('题','书卷')][0]
    sec=T[k].split('|')[0];spd=T[k].split('|')[4]
    rows=['|'.join([sec,tl,strip(nl),'1.4' if i==len(new)-1 else '1.0',spd]) for i,(nl,tl) in enumerate(zip(new,teo))]
    T2=T[:k]+rows+T[k:]
    if go: bak(t);open(t,'w',encoding='utf-8').write('\n'.join(T2))
    res.append('潮语')
print(b,'已改' if go else '演练',res)
