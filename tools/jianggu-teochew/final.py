#!/usr/bin/env python3
"""final.py：收尾。算每章普稿/潮稿，写 work/full/全本稿状态.tsv，更新 全本队列.tsv 状态列（音频/稿齐待录/稿），同步 docs/jianggu-queue.tsv，出清单。"""
import os,sys,glob,json,re,time
H=os.path.dirname(os.path.abspath(__file__));os.chdir(H);sys.path.insert(0,H)
from tc_lib import *
F=SOLO+'/work/full/全本队列.tsv'
rows=[l.split('\t') for l in open(F,encoding='utf-8').read().splitlines()]
head,body=rows[0],rows[1:]
if len(body[0])>4: body=[r[:4] for r in body]
st=[['章','体裁','普稿','潮稿','备注']];out=[head[:4]];n_ok=0;miss_t=[];miss_m=[]
chg=set(open('s1_todo.txt').read().split())|{f[4:-5] for f in glob.glob('rev/*.done') if open(f).read().startswith('fixed')}|set(open('r2list.txt').read().split())
exo=set(f'EXO{n}' for n in (3,6,12,15,16,17,18,19,20,21,22,23,24,25,26,27,28,29,31))
for r in body:
    o,b,ch,t=r;m=bool(find_md(ch) if ch!='PHM1' else find_md('PHM1'));tt=bool(glob.glob(f'{OUT}/{ch}-*.txt'))
    note=[]
    if ch in exo: note.append('新写普通话稿；Surface 已录旧版不同，是否重录待JOSHUA')
    elif ch in chg: note.append('稿已改（核稿/机械问题）')
    if not m: miss_m.append(ch)
    if not tt: miss_t.append(ch)
    new=o
    if m and tt and o!='音频': new='稿齐待录';n_ok+=1
    out.append([new,b,ch,t])
    st.append([ch,t,'有' if m else '缺','有' if tt else '缺','；'.join(note)])
open(SOLO+'/work/full/全本稿状态.tsv','w',encoding='utf-8').write('\n'.join('\t'.join(x) for x in st)+'\n')
txt='\n'.join('\t'.join(x) for x in out)+'\n'
open(F,'w',encoding='utf-8').write(txt)
open(REPO+'/docs/jianggu-queue.tsv','w',encoding='utf-8').write(txt)
print('稿齐待录',n_ok,'普稿缺',miss_m,'潮稿缺',len(miss_t),miss_t[:20])
