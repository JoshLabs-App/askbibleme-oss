#!/usr/bin/env python3
"""t_fill.py：补转缺潮语稿的章（失败重试 / 改稿后回炉），并对补的章全部做独立复核；严重错的章整章重转一次。"""
import os,sys,glob,json,subprocess,concurrent.futures as cf
H=os.path.dirname(os.path.abspath(__file__));os.chdir(H);sys.path.insert(0,H)
from tc_lib import *
Q=[l.split('\t')[2] for l in open(SOLO+'/work/full/全本队列.tsv',encoding='utf-8').read().splitlines()[1:]]
miss=[c for c in Q if not glob.glob(f'{OUT}/{c}-*.txt')]
print('缺',len(miss),miss,flush=True)
def one(c):
    for t in range(2):
        r=subprocess.run(['nice','-n','10','python3','tc.py',c],capture_output=True,text=True)
        o=(r.stdout or '').strip().splitlines()[-1:]
        if o and o[0].startswith('OK'): return c,'ok'
    return c,'FAIL '+(o[0][:100] if o else '')
with cf.ThreadPoolExecutor(5) as ex: R=dict(ex.map(one,miss))
bad=[c for c,s in R.items() if s!='ok']
print('补转失败',bad,flush=True)
ok=[c for c in miss if R[c]=='ok'];rep={}
def rv(c):
    r=subprocess.run(['nice','-n','10','python3','trev.py',c],capture_output=True,text=True)
    try: return c,json.loads(r.stdout.strip().splitlines()[-1])[c]
    except Exception: return c,['复核调用失败']
with cf.ThreadPoolExecutor(5) as ex: V=dict(ex.map(rv,ok))
sev={c:v for c,v in V.items() if v}
print('复核有严重',sev,flush=True)
for c in sev:
    for f in glob.glob(f'{OUT}/{c}-*.txt'): os.rename(f,f'{OUT}/_回炉/'+os.path.basename(f)+'.fill')
    open(f'note_{c}.txt','w',encoding='utf-8').write('；'.join(sev[c]))
    r=subprocess.run(['nice','-n','10','python3','tc.py',c,'--note',f'note_{c}.txt'],capture_output=True,text=True)
    print(c,(r.stdout or '').strip().splitlines()[-1:],flush=True)
json.dump({'bad':bad,'sev':sev},open('fill_result.json','w'),ensure_ascii=False)
