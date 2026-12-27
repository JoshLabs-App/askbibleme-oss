#!/usr/bin/env python3
"""r_all.py：按录音队列顺序，对尚未录的章（E）分块：Claude 核稿 → 复核 → 确认的严重缺陷自动改稿 → 标 rev/<章>.done。
章里已确认并改好的记 fixed；改不好的记 stuck（待人工）。"""
import json,os,sys,subprocess,glob,re,concurrent.futures as cf,time
H=os.path.dirname(os.path.abspath(__file__));os.chdir(H)
order=json.load(open('queue_order.json'))
TOOL='../review/jianggu-review.py'
JOBS=int(sys.argv[1]) if len(sys.argv)>1 else 3
CH=60
def sevs(ch):
    d=json.load(open(f'rev/{ch}.json'))
    if d.get('error'): return []
    V={v['i']:v['v'] for v in d.get('verdicts',[])}
    return [x for i,x in enumerate(d.get('severe',[])) if V.get(i,'drop' if 'verdicts' in d else 'confirm')=='confirm']
def fix(ch):
    S=sevs(ch)
    if not S: open(f'rev/{ch}.done','w').write('clean');return ch,'clean'
    if os.path.exists(f'../../草稿/{ch}.txt')==False: open(f'rev/{ch}.done','w').write('nodraft');return ch,'nodraft'
    open(f'{H}/issues/{ch}.rev.txt','w',encoding='utf-8').write('\n'.join('核稿严重缺陷（必须改对和合本）：稿中「%s」——%s'%(x['where'],x['issue']) for x in S)+'\n')
    r=subprocess.run(['nice','-n','10','python3',H+'/fix.py',ch,f'{H}/issues/{ch}.rev.txt'],capture_output=True,text=True)
    o=(r.stdout or '').strip().splitlines()[-1:] 
    ok=bool(o) and o[0].startswith('OK')
    open(f'rev/{ch}.done','w').write('fixed' if ok else 'stuck '+(o[0] if o else r.stderr[-100:]))
    return ch,'fixed' if ok else 'stuck'
for k in range(0,len(order),CH):
    chunk=[c for c in order[k:k+CH] if not os.path.exists(f'rev/{c}.done')]
    if not chunk: continue
    for mode in ([],['--verify']):
        subprocess.run(['nice','-n','10','python3',TOOL,'--list',','.join(chunk),'--out','rev','--jobs',str(JOBS)]+mode,cwd=H,capture_output=True,text=True)
    with cf.ThreadPoolExecutor(JOBS) as ex:
        for ch,st in ex.map(fix,chunk): print(ch,st,flush=True)
print('R完',flush=True)
