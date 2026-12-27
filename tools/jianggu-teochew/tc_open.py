#!/usr/bin/env python3
"""tc_open.py <ID> [方案目录]：把 rewrite_open.py 出的新卷首开场（普通话）转成潮语，只出方案（JSON：每行潮语），不改文件。
规则沿用 tc.py 的转写规矩（SYS）；两者都在写，别同时改规则。"""
import sys,os,re,json,ast,subprocess,time
HERE=os.path.dirname(os.path.abspath(__file__));sys.path.insert(0,HERE)
from open_lib import *
b=sys.argv[1];D=sys.argv[2] if len(sys.argv)>2 else '/tmp/open-new'
j=json.load(open(f'{D}/{b}.json',encoding='utf-8'))
src=open(HERE+'/tc.py',encoding='utf-8').read()
SYS=re.search(r"SYS='''(.*?)'''",src,re.S).group(1)
new=[strip(x) for x in j['new']]
lines='\n'.join(f'{i}|{x}' for i,x in enumerate(new))
pr=f'书卷：{b}　这是卷首开场概述，全部按潮语口播转写。\n请转写下面这些编号行（只输出「编号|潮语」）：\n{lines}\n'
out={}
for k in range(3):
    r=subprocess.run(['claude','-p','--model','sonnet','--tools','','--no-session-persistence','--system-prompt',SYS],input=pr,capture_output=True,text=True,timeout=600,cwd='/tmp')
    for l in r.stdout.splitlines():
        m=re.match(r'^\s*(\d+)\s*[|｜]\s*(.+)$',l)
        if m and int(m.group(1))<len(new): out[int(m.group(1))]=m.group(2).strip()
    miss=[i for i in range(len(new)) if i not in out]
    bad=[i for i in out if VAGUE.search(out[i]) or re.search('[A-Za-z{}]',out[i])]
    if not miss and not bad: break
    pr+=f'\n上次漏行或违规：{miss+bad}，请全部重写。'
    time.sleep(3)
j['teo']=[out.get(i,'') for i in range(len(new))]
j['teo_problems']=[i for i in range(len(new)) if not out.get(i)]
json.dump(j,open(f'{D}/{b}.json','w',encoding='utf-8'),ensure_ascii=False,indent=1)
print(b,'teo OK' if not j['teo_problems'] else 'teo 缺行 '+str(j['teo_problems']))
