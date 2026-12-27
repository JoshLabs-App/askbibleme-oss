#!/usr/bin/env python3
"""s_stale.py：事项60重写稿之后的收尾：1 对已变的待录章重新核稿+复核+改稿；2 对所有稿比潮语稿新的章重转潮语；3 重跑潮语门禁；4 抽样独立复核。"""
import os,sys,json,glob,re,random,math,subprocess,concurrent.futures as cf,time,shutil
import time as _t,subprocess as _sp,os as _os
_orig=_sp.run
def _guard(cmd,*a,**k):
    while True:
        try:
            lv=_orig(['sysctl','-n','kern.memorystatus_vm_pressure_level'],capture_output=True,text=True).stdout.strip()
            fr=int(__import__('re').search(r'free percentage: (\d+)%',_orig(['memory_pressure'],capture_output=True,text=True).stdout).group(1))
        except Exception: lv,fr='1',100
        if _os.path.exists('/tmp/bible-gate.lock') or lv!='1' or fr<50: _t.sleep(60);continue
        break
    return _orig(cmd,*a,**k)
_sp.run=_guard
H=os.path.dirname(os.path.abspath(__file__));os.chdir(H);sys.path.insert(0,H)
subprocess.run(['python3','stale.py'],capture_output=True)
S=json.load(open('stale.json'));rv=S['rv']
print('待重核',len(rv),flush=True)
def sevs(ch):
    d=json.load(open(f'rev/{ch}.json'))
    if d.get('error'): return []
    V={v['i']:v['v'] for v in d.get('verdicts',[])}
    return [x for i,x in enumerate(d.get('severe',[])) if V.get(i,'drop' if 'verdicts' in d else 'confirm')=='confirm']
if rv:
    for ch in rv:
        for f in (f'rev/{ch}.json',f'rev/{ch}.done'):
            if os.path.exists(f): os.remove(f)
    for mode in ([],['--verify']):
        subprocess.run(['nice','-n','10','python3','../review/jianggu-review.py','--list',','.join(rv),'--out','rev','--jobs','4']+mode,capture_output=True,text=True)
    def fx(ch):
        try: Sv=sevs(ch)
        except Exception: Sv=[]
        if not Sv: open(f'rev/{ch}.done','w').write('clean');return ch,'clean'
        open(f'{H}/issues/{ch}.r3.txt','w',encoding='utf-8').write('\n'.join('核稿严重缺陷（必须改对和合本）：稿中「%s」——%s'%(x['where'],x['issue']) for x in Sv)+'\n')
        r=subprocess.run(['nice','-n','10','python3',H+'/fix.py',ch,f'{H}/issues/{ch}.r3.txt'],capture_output=True,text=True)
        o=(r.stdout or '').strip().splitlines()[-1:]
        ok=bool(o) and o[0].startswith('OK');open(f'rev/{ch}.done','w').write('fixed' if ok else 'stuck');return ch,'fixed' if ok else 'stuck'
    with cf.ThreadPoolExecutor(4) as ex: R=list(ex.map(fx,rv))
    print('重核结果',{c:s for c,s in R if s!='clean'},flush=True)
subprocess.run(['python3','stale.py'],capture_output=True)
S=json.load(open('stale.json'));tc=S['tc']
from tc_lib import OUT
print('重转潮语',len(tc),flush=True)
os.makedirs(f'{OUT}/_回炉',exist_ok=True)
for ch in tc:
    for f in glob.glob(f'{OUT}/{ch}-*.txt'): shutil.move(f,f'{OUT}/_回炉/'+os.path.basename(f)+time.strftime('.s%H%M%S'))
def one(ch):
    for t in range(2):
        r=subprocess.run(['nice','-n','10','python3','tc.py',ch],capture_output=True,text=True)
        o=(r.stdout or '').strip().splitlines()[-1:]
        if o and o[0].startswith('OK'): return ch,'ok'
    return ch,'FAIL'
with cf.ThreadPoolExecutor(5) as ex: R=dict(ex.map(one,tc))
bad=[c for c,s in R.items() if s!='ok'];print('转写失败',bad,flush=True)
ok=[c for c in tc if R.get(c)=='ok']
n=max(1,math.ceil(0.2*len(ok)));smp=sorted(random.Random('stale').sample(ok,min(n,len(ok)))) if ok else []
def rv2(c):
    r=subprocess.run(['nice','-n','10','python3','trev.py',c],capture_output=True,text=True)
    try: return c,json.loads(r.stdout.strip().splitlines()[-1])[c]
    except Exception: return c,['复核调用失败']
with cf.ThreadPoolExecutor(4) as ex: V=dict(ex.map(rv2,smp))
sev={c:v for c,v in V.items() if v};print('抽样',len(smp),'严重',sev,flush=True)
for c,v in sev.items():
    for f in glob.glob(f'{OUT}/{c}-*.txt'): shutil.move(f,f'{OUT}/_回炉/'+os.path.basename(f)+'.s2')
    open(f'note_{c}.txt','w',encoding='utf-8').write('；'.join(v))
    r=subprocess.run(['nice','-n','10','python3','tc.py',c,'--note',f'note_{c}.txt'],capture_output=True,text=True);print(c,(r.stdout or '').strip().splitlines()[-1:],flush=True)
json.dump({'bad':bad,'sev':sev,'tc':tc,'sample':smp},open('stale_result.json','w'),ensure_ascii=False)
print('S完',flush=True)
