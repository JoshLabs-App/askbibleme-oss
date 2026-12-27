#!/usr/bin/env python3
"""fix.py <章> <问题文件>  按缺陷清单让 Claude 修一章普通话草稿，过 local_write 门禁，出 G稿。失败保留原稿。
问题文件：每行一条缺陷。成功打印 'OK 章'，失败 'FAIL 章 原因'。"""
import sys,os,re,shutil,subprocess
HERE=os.path.expanduser('~/Desktop/APP/圣经项目/01AskBible/audio/jianggu/solo');os.chdir(HERE);sys.path.insert(0,HERE)
ch=sys.argv[1];iss=[l.strip() for l in open(sys.argv[2],encoding='utf-8') if l.strip()]
sys.argv=[sys.argv[0]]
import local_write as lw, genres
d=f'草稿/{ch}.txt'
if not os.path.exists(d): print('FAIL',ch,'无草稿');sys.exit(1)
os.makedirs('草稿/_c175备份',exist_ok=True)
bk=f'草稿/_c175备份/{ch}.txt'
if not os.path.exists(bk): shutil.copy(d,bk)
old=open(d,encoding='utf-8').read();src=lw.info(ch);sent=lw.cuv_sentences(ch)
SYS,_=genres.system(ch,lw.SAMPLE)
GUIDE='''处理要点：①「念法入口播」＝某句口播文字其实是导演提示（如「学保罗，恳切」「放低」「慢慢讲」），删掉该句，或把提示只留在花括号念法里；②禁用词：末了→到最后，上回/上一回→前一章，孩子们/朋友们→小子们（只在对听众说话处；经文原句里的字面不动）；③「小子们」问句数：叙事/福音恰好 1 处，其他文体 0–1 处，多的改成不带「小子们」的陈述，缺的在全章最高处补一句；④卷首章概述：首句「现在，咱们要来讲一卷新书，叫某某。」，200 字内，不带称呼，作者与背景照对照表（data/book-authorship.json）确定地写，有明确作者的写「这卷书是某某写的」，书上没有署名的写「书上没有署名」，不写「教会普遍认为」「一般认为」；⑤经文引文和数目、人物、地点、事件顺序，一律照和合本。凡本次缺陷没点到的句子，原样保留，不要改写风格。输出完整草稿，只输出草稿本身，格式同原稿（含花括号念法）。'''
probs=list(iss);txt=old
for rnd in range(1,4):
    prompt=(f'请修改 {ch} 这一章的讲古稿。\n\n缺陷清单（必须逐条解决）：\n- '+'\n- '.join(probs)+f'\n\n{GUIDE}\n\n本章脉络与和合本全文：\n{src}\n\n现有草稿：\n{txt if rnd>1 else old}\n')
    try: raw=lw.claude_cli(prompt,SYS)
    except Exception as e: print('FAIL',ch,'claude',str(e)[:80]);sys.exit(1)
    new=lw.clean(raw);p,st=lw.gate(ch,new,src,sent)
    if not p:
        open(d,'w',encoding='utf-8').write(new)
        br=subprocess.run(['bash','gb.sh',ch],capture_output=True,text=True)
        if br.returncode==0 and 'Error' not in br.stdout+br.stderr: print('OK',ch,'轮',rnd);sys.exit(0)
        p=['BUILD '+(br.stdout+br.stderr).strip()[-120:]]
    probs=iss+['上一版仍有问题：']+p;txt=new
shutil.copy(bk,d);print('FAIL',ch,'门禁未过',p[:2]);sys.exit(1)
