#!/usr/bin/env python3
"""rewrite_open.py <书卷 ID> [输出目录]：按 data/book-authorship.json 重写该卷第 1 章「卷首介绍」的普通话行（草稿格式，带{念法|停顿}）。
只出方案，不改文件；结果 JSON 写到输出目录/<ID>.json。claude -p（sonnet），不碰工具。"""
import sys,os,re,json,subprocess,time
sys.path.insert(0,os.path.dirname(os.path.abspath(__file__)))
from open_lib import *
b=sys.argv[1];OUT=sys.argv[2] if len(sys.argv)>2 else '/tmp/open-new';os.makedirs(OUT,exist_ok=True)
d=draft_lines(b)
if not d or not d[2]: print('无开场',b);sys.exit(2)
f,L,(s,e)=d;old=L[s:e];t=TABLE[b]
SYS='''你是讲古稿的改稿员。讲古稿是一位信主多年的老弟兄，给小辈讲圣经，口吻平实亲切，句子短。现在改「卷首介绍」（每卷第一章开头那一小段，讲这卷书是谁写的、写给谁、什么时候、讲什么、和前后书卷怎么接上）。
死规矩：
1 作者与背景只按给你的「对照表」写，不添表里没有的事，不报表里没有的年份。表里 kind=signed/titled 的卷：作者要斩钉截铁，直接说「这卷书是某某写的」，再用一句口语讲圣经里的凭据（书里自己写明，或耶稣、使徒说过）；kind=anon 的卷：照实说「书上没有署名」，再讲书里怎样提到它或写到什么，最后一句正面写它怎样被接受：这卷书一直收在圣经里，教会当作神的话来读（可换成口语说法）。不硬点名字，也不写成「有人认为」。
2 严禁出现：教会普遍认为、普遍认为、一般认为、历来认为、传统认为、传统上、据说、相传、有人认为、学者认为、通常认为、历来都说、通说、没有定论、说法不一。写作时间只写经文明说的；经文没写年代就写「书里没有写是哪一年」或干脆略去，不猜。
3 神是发起者：写神召、显现、对人说、差遣、吩咐；不写「神遇见了某人」「与神相遇」这类把神放在平等位置的话。
4 保留老稿里其余仍正确的内容（全书讲什么、章节数、前后卷衔接、读者等），只改作者、成书时间地点、写给谁、写作目的这几处；老稿与对照表矛盾的，按对照表改。
5 格式：每行一句或几句，行尾带「{念法|停顿秒}」，念法与停顿沿用老稿相近的行，新增行照老稿的风格写；第一行（「现在，咱们要来讲一卷……，叫某某。」）和最后一行（转入正文的那一句）原样保留，一字不改，连同它们的念法。
6 不带称呼（不写小子们、各位、孩子们、朋友们）；不写括号和章节号（如「（1:1）」），要引就口语化说「书一开头就说」；不用破折号、不用 Emoji。人物的话和经文引文如要引，照和合本，放在“”里。
7 总长（不含花括号）不超过 260 字，行数不限。
只输出一个 JSON 数组，每个元素是一行完整的稿行（含花括号念法），不要任何说明。'''
row=json.dumps({k:t[k] for k in ('name','kind','author','line','date','to')},ensure_ascii=False)
prompt=f'书卷 {b}\n对照表：{row}\n\n老稿「卷首介绍」各行（原样）：\n'+'\n'.join(old)+'\n\n请输出改好的整段（JSON 数组）。'
def ok(lines):
    P=[]
    if not isinstance(lines,list) or not lines: return ['不是数组']
    if lines[0]!=old[0]: P.append('第一行被改')
    if lines[-1]!=old[-1]: P.append('最后一行被改')
    plain=''.join(strip(x) for x in lines)
    if len(plain)>300: P.append(f'太长{len(plain)}')
    for x in lines:
        if not re.search(r'\{[^}]*\|[0-9.]+\}$',x): P.append('缺念法：'+x[:20])
        if VAGUE.search(x) or re.search(r'通说|没有定论|说法不一|小子们|各位|孩子们|朋友们|遇见了神|神遇见|与神相遇|（\d',x): P.append('违禁：'+x[:30])
    return P
probs=[]
for k in range(3):
    pr=prompt+('\n上一版的问题，请避免：'+'；'.join(probs) if probs else '')
    r=subprocess.run(['claude','-p','--model','sonnet','--tools','','--no-session-persistence','--system-prompt',SYS],input=pr,capture_output=True,text=True,timeout=600,cwd='/tmp')
    m=re.search(r'\[.*\]',r.stdout,re.S)
    try: lines=json.loads(m.group(0)) if m else None
    except Exception: lines=None
    probs=ok(lines) if lines else ['输出不是 JSON 数组']
    if not probs: break
    time.sleep(3)
json.dump({'book':b,'old':old,'new':lines if not probs else lines,'problems':probs},open(f'{OUT}/{b}.json','w',encoding='utf-8'),ensure_ascii=False,indent=1)
print(b,'OK' if not probs else 'PROBLEMS '+';'.join(probs)[:100])
