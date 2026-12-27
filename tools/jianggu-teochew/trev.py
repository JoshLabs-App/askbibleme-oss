#!/usr/bin/env python3
"""trev.py <章,章,...> 独立抽样复核：只读普通话原稿 + 潮语稿，找严重错误。输出 JSON 到 stdout：{章:[issue...]}"""
import sys,os,re,json,subprocess
sys.path.insert(0,os.path.dirname(os.path.abspath(__file__)))
from tc_lib import *
SYS='''你是潮州话讲古稿的独立复核员，只依据给你的普通话原稿行和对应的潮语转写行判断。逐行对照，只报严重错误，不报风格、用字习惯、方言词选择偏好：
严重＝①漏译（原行有意思或整句在潮语行里没有）；②添加了原稿没有的情节、人物、数目、地名、评论；③意思反了或错了（人物、数目、时间、事件顺序、说话人）；④引号里的和合本经文或人物的话被改动（引号内应与原稿逐字相同）；⑤称呼违规（听众称呼必须是「小子们呀」，不得出现「孥囝啊」「各位」「孩子们」）；⑥出处书卷章节错；⑦整段（连续3行以上）仍是原样普通话书面腔没转（单独一两行与原稿相同不算，短句和引号经文本来可以不变）；⑧念法/舞台提示混进了口播。
拿不准不报。只输出 JSON：{"severe":[{"row":行号,"issue":"≤40字"}]}，没有就输出 {"severe":[]}。'''
res={}
for ch in sys.argv[1].split(','):
    fs=glob.glob(f'{OUT}/{ch}-*.txt')
    if not fs: res[ch]=['无潮语稿'];continue
    L=[l.rstrip('\n').split('|') for l in open(fs[0],encoding='utf-8') if not l.startswith('#') and l.strip()]
    txt='\n'.join(f'{i}\n普：{x[2]}\n潮：{x[1]}' for i,x in enumerate(L) if len(x)>=3)
    for t in range(3):
        r=subprocess.run(['claude','-p','--model','sonnet','--tools','','--no-session-persistence','--system-prompt',SYS],input=f'章：{ch}\n\n{txt}\n',capture_output=True,text=True,timeout=900,cwd='/tmp')
        m=re.search(r'\{.*\}',r.stdout or '',re.S)
        try: res[ch]=[f"行{x['row']}:{x['issue']}" for x in json.loads(m.group(0))['severe']];break
        except Exception: res[ch]=['复核调用失败']
print(json.dumps(res,ensure_ascii=False))
