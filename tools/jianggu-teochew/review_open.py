#!/usr/bin/env python3
"""review_open.py <ID> [方案目录]：另开 claude 会话，独立核对新卷首开场（普通话）有没有事实错误、超出对照表的断言、模糊说法。结果写 <ID>.review.json。"""
import sys,os,re,json,subprocess
sys.path.insert(0,os.path.dirname(os.path.abspath(__file__)))
from open_lib import *
b=sys.argv[1];D=sys.argv[2] if len(sys.argv)>2 else '/tmp/open-new'
j=json.load(open(f'{D}/{b}.json',encoding='utf-8'));t=TABLE[b]
ev='\n'.join(f"{e['ref']}：{e['text']}" for e in t['ev'])
pr=f'''你是圣经事实的独立复核员。下面是一段讲古稿的「卷首介绍」（讲{t['name']}），请只凭和合本经文和对照表逐句核对。
对照表（已核对过的写法）：作者句：{t['line']}；背景：{t['date']}；读者：{t['to']}；证据经文：\n{ev}
要核对的稿子：
'''+'\n'.join(strip(x) for x in j['new'])+'''
找出：1 事实错误（卷数、顺序、章数、人物、地点、数目）；2 超出对照表和经文的断言（尤其作者、年代、写给谁）；3 模糊说法（教会普遍认为、一般认为、据说、有人认为等）；4 把神写成与人平等的措辞（如神遇见了某人）。
只输出一个 JSON：{"ok":true或false,"problems":["第几句：问题"]}，没问题 problems 为空数组。'''
r=subprocess.run(['claude','-p','--model','sonnet','--tools','','--no-session-persistence'],input=pr,capture_output=True,text=True,timeout=600,cwd='/tmp')
m=re.search(r'\{.*\}',r.stdout,re.S)
try: d=json.loads(m.group(0))
except Exception: d={'ok':False,'problems':['复核输出无法解析']}
json.dump(d,open(f'{D}/{b}.review.json','w',encoding='utf-8'),ensure_ascii=False)
print(b,'OK' if d['ok'] and not d['problems'] else 'ISSUE '+'；'.join(d['problems'])[:200])
