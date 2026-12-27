#!/usr/bin/env python3
"""t_all.py：潮语全本稿总调度。按卷：转写 → 门禁(tc.py内) → 抽样复核(≥10%) → 有严重错整卷回炉(至多2轮) → 记状态。
并发上限读 cap.txt（默认3，≤6）；work/c175/STOP 存在则不再开新任务。"""
import json,os,sys,re,glob,math,random,subprocess,threading,time,shutil,concurrent.futures as cf
H=os.path.dirname(os.path.abspath(__file__));os.chdir(H);sys.path.insert(0,H)
from tc_lib import *
Q=[l.rstrip('\n').split('\t') for l in open(SOLO+'/work/full/全本队列.tsv',encoding='utf-8')][1:]
BK={};
for st,o,ch,t in Q: BK.setdefault(re.match(r'([1-3A-Z]{3})',ch).group(1),[]).append(ch)
E=set(json.load(open('queue_order.json')))
os.makedirs(OUT,exist_ok=True)
TTS=os.path.expanduser('~/Desktop/APP/00AIMODEL/teochew-tts/jianggu/')
DOCT=REPO+'/docs/story-scripts/teochew/'
LEG={}
for f in glob.glob(DOCT+'*.txt'):
    LEG[os.path.basename(f).split('-')[0]]=f
for d in glob.glob(TTS+'mat*')+glob.glob(TTS+'jhn*'):
    m=re.match(r'(mat|jhn)(\d+)$',os.path.basename(d))
    if m and os.path.exists(d+'/script.txt'):
        ch={'mat':'MAT','jhn':'JHN'}[m.group(1)]+m.group(2);LEG.setdefault(ch,d+'/script.txt')
def install_legacy():
    for ch,f in LEG.items():
        if glob.glob(f'{OUT}/{ch}-*.txt'): continue
        md=find_md(ch)
        if not md: continue
        t=re.sub('[^一-鿿0-9A-Za-z]','',os.path.basename(md)[len(ch)+1:-3])
        s=open(f,encoding='utf-8').read().replace('孥囝啊','小子们呀')
        open(f'{OUT}/{ch}-{t}.txt','w',encoding='utf-8').write('# 旧版潮语稿（已有，保留原样，只把称呼改成小子们呀；已有录音的不返工）\n'+s)
install_legacy()
IS_LEG=lambda ch: ch in LEG
cap=lambda: min(6,max(1,int(open('cap.txt').read().strip()))) if os.path.exists('cap.txt') else 3
lock=threading.Lock();running=[0]
def mem_ok():
    try:
        hm=time.strftime('%H%M')
        if '1405'<=hm<'1440' or os.path.exists('/tmp/bible-gate.lock'): return False
        lv=subprocess.run(['sysctl','-n','kern.memorystatus_vm_pressure_level'],capture_output=True,text=True).stdout.strip()
        fr=re.search(r'free percentage: (\d+)%',subprocess.run(['memory_pressure'],capture_output=True,text=True).stdout)
        return lv=='1' and fr and int(fr.group(1))>=50
    except Exception: return True
def run(cmd):
    while True:
        if os.path.exists('STOP'): return None
        if not mem_ok(): time.sleep(60);continue
        with lock:
            if running[0]<cap(): running[0]+=1;break
        time.sleep(5)
    try: return subprocess.run(['nice','-n','10']+cmd,capture_output=True,text=True,timeout=2400)
    except Exception as e: return None
    finally:
        with lock: running[0]-=1
def conv(ch,note_file=None):
    if glob.glob(f'{OUT}/{ch}-*.txt'): return ch,'have'
    for t in range(2):
        r=run(['python3','tc.py',ch]+(['--note',note_file] if note_file else []))
        if r is None: return ch,'stop'
        o=(r.stdout or '').strip().splitlines()[-1:] 
        if o and o[0].startswith('OK'): return ch,'ok'
    return ch,'FAIL '+(o[0][:150] if o else (r.stderr or '')[-100:])
ST=json.load(open('t_status.json')) if os.path.exists('t_status.json') else {}
def save(): json.dump(ST,open('t_status.json','w'),ensure_ascii=False,indent=1)
def ready(b): return all((c not in E) or os.path.exists(f'rev/{c}.done') for c in BK[b])
def do_book(b):
    s=ST.setdefault(b,{'state':'run','attempt':0,'fail':[],'sample':[],'issues':{}});note_file=None
    chs=BK[b]
    while s['attempt']<3:
        with cf.ThreadPoolExecutor(6) as ex: R=list(ex.map(lambda c:conv(c,note_file),chs))
        if os.path.exists('STOP'): save();return
        s['fail']=[f'{c}:{st}' for c,st in R if st.startswith('FAIL')]
        pool=[c for c in chs if not IS_LEG(c) and glob.glob(f'{OUT}/{c}-*.txt')]
        n=max(1,math.ceil(0.1*len(chs)));n=min(n,len(pool))
        smp=sorted(random.Random(f'{b}{s["attempt"]}').sample(pool,n)) if pool else []
        s['sample']=smp;s['issues']={}
        def rv(c):
            r=run(['python3','trev.py',c]);
            try: return c,json.loads(r.stdout.strip().splitlines()[-1])[c]
            except Exception: return c,['复核调用失败']
        with cf.ThreadPoolExecutor(6) as ex: V=list(ex.map(rv,smp))
        bad={c:v for c,v in V if v}
        s['issues']=bad
        if not bad: s['state']='通过';save();return
        s['attempt']+=1
        if s['attempt']>=3:
            s['state']='待人工(抽样仍有严重错)';save();return
        note='\n'.join(f'{c}: '+'；'.join(v) for c,v in bad.items())[:1800]
        note_file=f'note_{b}.txt';open(note_file,'w',encoding='utf-8').write(note)
        for c in chs:
            if not IS_LEG(c):
                os.makedirs(f'{OUT}/_回炉',exist_ok=True)
                for f in glob.glob(f'{OUT}/{c}-*.txt'): shutil.move(f,f'{OUT}/_回炉/'+os.path.basename(f)+time.strftime('.%H%M%S'))
        s['state']=f'回炉第{s["attempt"]}次';save()
    save()
while True:
    if os.path.exists('STOP'): break
    todo=[b for b in BK if ST.get(b,{}).get('state') not in('通过',) and not str(ST.get(b,{}).get('state','')).startswith('待人工')]
    if not todo: print('T完');break
    rd=[b for b in todo if ready(b)]
    if not rd: time.sleep(120);continue
    for b in rd[:1]:
        print(time.strftime('%H:%M'),'开卷',b,flush=True);do_book(b);print(time.strftime('%H:%M'),b,ST[b]['state'],ST[b]['fail'][:3],flush=True)
