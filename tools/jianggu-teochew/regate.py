import sys,os,glob,re,json
sys.path.insert(0,os.path.dirname(os.path.abspath(__file__)))
from tc_lib import *
Q=[l.split('\t')[2] for l in open(SOLO+'/work/full/全本队列.tsv',encoding='utf-8').read().splitlines()[1:]]
bad={}
for ch in Q:
    fs=glob.glob(f'{OUT}/{ch}-*.txt')
    if not fs: bad[ch]=['无稿'];continue
    L=open(fs[0],encoding='utf-8').read().splitlines()
    if L[0].startswith('# 旧版'): continue
    teo=[l.split('|')[1] for l in L[1:] if l.strip()]
    f,rows=src_rows(ch);use=[r for r in rows if r[0]!='pause']
    P=gate(ch,use,teo)
    if P: bad[ch]=P
json.dump(bad,open('regate.json','w'),ensure_ascii=False,indent=0)
print(len(bad),{k:v[:2] for k,v in list(bad.items())[:15]})
