#!/usr/bin/env python3
"""tc.py <章> [--redo-note 文件]：普通话定稿 → 潮语口播稿（claude sonnet），过潮语门禁，写 teochew/全本稿/<章>-<题>.txt。
打印 'OK 章' / 'FAIL 章 原因'。已有且门禁过的跳过。"""
import sys,os,re,subprocess,json,time
sys.path.insert(0,os.path.dirname(os.path.abspath(__file__)))
from tc_lib import *
ch=sys.argv[1];note=''
if '--note' in sys.argv: note=open(sys.argv[sys.argv.index('--note')+1],encoding='utf-8').read()
os.makedirs(OUT,exist_ok=True)
old=glob.glob(f'{OUT}/{ch}-*.txt')
f,rows=src_rows(ch);use=[r for r in rows if r[0]!='pause']
SYS='''你是潮州话（汕头、潮州一带的潮汕话）讲古稿的转写员。任务：把一章普通话讲古稿，逐行转写成潮州人平常讲的话的口播文字稿（用常见潮语汉字书写，供后续潮语配音）。一位自家老弟兄，在讲圣经故事给小辈听。
硬规矩（逐条遵守）：
1 逐行对应：给你编号的普通话行，你就输出同编号的潮语行，格式「编号|潮语」，一行一条，不合并、不拆分、不漏行、不加说明；不输出任何别的话。
2 只转写，不创作：人物、次序、数目、地名、意思不变；不增加经文以外的情节，不加评论和大道理，不加原稿没有的句子；长句可拆短但仍写在同一行内（用逗号句号）。
3 引号“”里的话（和合本经文或人物说的话）原样照抄，一个字不改，保留引号；引号外的叙述才转成潮语。引号里出现「甚么」也照抄。
4 称呼：普通话「小子们」一律写「小子们呀」；不得写「孥囝啊」「各位」「孩子们」「朋友们」。「咱们」写「俺」。开场概述不带任何称呼。
5 卷首章第一句「现在，咱们要来讲一卷新书，叫某某。」写成「今下，俺欲来诐一卷新书，叫某某。」；作者与背景句照普通话稿直转（普通话稿写「这卷书是某某写的」「书上没有署名」就照写），不加「教会普遍认为」「一般认为」「据说」这类模糊说法，不说「历来都说」；神是发起者，不写「神遇见了某人」。
6 专名（人名地名书卷名）一律照普通话稿的写法（和合本），不改字；「使徒行传」「路加」照写原字（读音由配音表处理，不要自己改字，也不要写拼音）。书卷名、章节数（如「第三节」「路加福音四章二十六节」）原样保留。
6b 普通话稿里若还有「上回」「下回」「末了」「孩子们」「朋友们」这类词：上回→前一章，下回→下一章，末了→到最后，对听众说的「孩子们/朋友们」→小子们呀；故事里真实的小孩写「囝仔」，真实的朋友（如约伯的朋友们）写「朋友」；其余照转。
7 用字：只用汉字和中文标点，不用拉丁字母、拼音、数字符号、括号注释、Emoji，不写念法或舞台提示。
8 用词（普通话→潮语）：的→介，他/她/它→伊，他们→伊人，说→呾，讲→诐，这→衹，那→许，不→唔，没有/没→无（还没→未），我们/咱们→俺（对方「你们」→恁），什么→乜个，谁→底个，哪里→底块，那里→许块，这里→衹块，走→行，站→徛，吃/喝→食，给→分，和→佮，被→乞，把→将，要→欲，里→内，天→日，回去→返去，找→觅，怕→惊，孩子→囝，治/医→医，自己→家己，对他说→同伊呾，可是/不过→毋过，只是→只是，很/真→真，才→才，就→就。语气像潮州老人家平常讲古：短句、带停顿，口语，不书面腔，不堆文言。
样例（普通话→潮语）：
他对门徒说：“你们为什么犯神的诫命呢？”→伊同门徒呾：“你们为什么犯神的诫命呢？”
五个饼的事，还没有过去多久，他们又愁起来了。→五个饼介事，还未过去几久，伊人，又愁起来了。
我们可以想见，没有谁多问一句。→俺可以想到，无人多问一句。
小子们，他们不是丢开耶和华去拜别的神，是照自己的意思造了一头牛犊。→小子们呀，伊人毋是将耶和华放掉去拜别个神，是照家己介意思，做了一头牛犊。'''
def call(prompt):
    for t in range(3):
        r=subprocess.run(['claude','-p','--model','sonnet','--tools','','--no-session-persistence','--system-prompt',SYS],input=prompt,capture_output=True,text=True,timeout=900,cwd='/tmp')
        if r.returncode==0 and r.stdout.strip(): return r.stdout
        time.sleep(20)
    raise RuntimeError('claude 失败 '+(r.stderr or '')[:100])
need=[(i,r) for i,r in enumerate(use) if r[0] in('n','title')]
teo={}
for i,r in enumerate(use):
    if r[0]=='v': teo[i]=vtext(r[2])
probs=[];prev={}
for rnd in range(1,4):
    todo=[(i,r) for i,r in need if (rnd==1 or i in bad)] if rnd>1 else need
    lines='\n'.join(f'{i}|{r[2]}' for i,r in todo)
    pr=f'书卷：{bookname(ch)}　章：{ch}\n{"本卷抽查发现的问题（务必避免）：\n"+note+chr(10) if note else ""}{"上一版这些行有问题，请重转：\n"+chr(10).join(probs)+chr(10) if probs else ""}\n请转写下面这些编号行（只输出「编号|潮语」）：\n{lines}\n'
    try: raw=call(pr)
    except Exception as e: print('FAIL',ch,str(e)[:80]);sys.exit(1)
    for l in raw.splitlines():
        m=re.match(r'^\s*(\d+)\s*[|｜]\s*(.+)$',l)
        if m and int(m.group(1)) in dict(todo): teo[int(m.group(1))]=m.group(2).strip()
    miss=[i for i,_ in need if i not in teo]
    if miss: probs=[f'漏了行 {i}' for i in miss];bad=set(miss);continue
    P=gate(ch,use,[teo[i] for i in range(len(use))])
    if not P: break
    probs=P;bad=set(int(re.match(r'行(\d+)',p).group(1)) for p in P if re.match(r'行(\d+)',p)) or {i for i,_ in need}
else:
    open(f'{OUT}/{ch}.fail.txt','w',encoding='utf-8').write('\n'.join(probs)+'\n\n'+'\n'.join(f'{i}|{teo.get(i,"")}' for i in range(len(use))))
    print('FAIL',ch,'门禁未过',probs[:3]);sys.exit(1)
title=re.sub(r'[^一-鿿0-9A-Za-z]','',use[0][2])
for o in old: os.remove(o)
for o in glob.glob(f'{OUT}/{ch}.fail.txt'): os.remove(o)
L=[f'# 节|潮语讲古|普通话对照|句后停顿秒|语速|角色（本稿只定文字，角色与停顿转音频时再细化）。照普通话定稿 {os.path.basename(f)} 转，{time.strftime("%Y-%m-%d")}']
pz=[];k=0
for r in rows:
    if r[0]=='pause' and pz: pz[-1]=2.0
    elif r[0]!='pause': pz.append(1.0)
for i,r in enumerate(use):
    kind,sec,m=r;sc=re.sub(r'（.*','',sec) if sec else '题'
    if i==0: sc='题'
    sec_end=(i+1==len(use) or use[i+1][1]!=sec)
    gap=max(pz[i],1.4) if sec_end else pz[i]
    L.append(f'{sc}|{teo[i]}|{vtext(m) if kind=="v" else m}|{gap}|{0.78 if kind=="v" else 0.84}')
open(f'{OUT}/{ch}-{title}.txt','w',encoding='utf-8').write('\n'.join(L)+'\n')
print('OK',ch,'轮',rnd)
