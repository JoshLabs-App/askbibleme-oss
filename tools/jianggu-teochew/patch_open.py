#!/usr/bin/env python3
"""patch_open.py：独立复核（review_open.py）查出的事实小错，逐句改进 草稿 / G稿 / 潮语全本稿（潮语那一行重新转写）。"""
import sys,os,re,glob,json,subprocess,shutil
HERE=os.path.dirname(os.path.abspath(__file__));sys.path.insert(0,HERE)
from open_lib import *
SYS=re.search(r"SYS='''(.*?)'''",open(HERE+'/tc.py',encoding='utf-8').read(),re.S).group(1)
FIX=[
('1TI','整卷书讲保罗怎样嘱咐提摩太照管教会，也讲祷告、敬虔和作长老的条件。','整卷书讲保罗怎样嘱咐提摩太照管教会，也讲祷告、敬虔和作监督的条件。'),
('1TI','它承接《使徒行传》里保罗在以弗所牧养的背景，往后接《提摩太后书》和《提多书》。','它往后接《提摩太后书》和《提多书》。'),
('COL','；往前连着以弗所书、腓立比书，往后接帖撒罗尼迦前书，几卷都从恩惠、平安起头。','。'),
('EPH','信里只露出一件事：他听见他们信从主耶稣、亲爱众圣徒，就不住感谢，祷告常题到他们。','信里还说，他听见他们信从主耶稣、亲爱众圣徒，就为他们不住地感谢神，祷告的时候常提到他们。'),
('EZR','不过书里从第七章起，以斯拉就用“我”讲自己的事','不过书里从第七章末了起，以斯拉就用“我”讲自己的事'),
('HAB','整卷书不是他替神向人宣讲，倒是他替人向神发问，跟神一问一答。','书里先是先知同神一问一答，后头是一篇祷告。'),
('JAS','圣经里有一位雅各，称为主的兄弟，加拉太书又说他是教会的柱石。','圣经里有一位被称为主的兄弟的雅各。'),
('JER','前面是以赛亚书，后面是耶利米哀歌，都是这段光景里的话。','前面是以赛亚书，后面是耶利米哀歌。'),
('JOS','申命记停在摩西临终的地方','申命记记到摩西去世为止'),
('JUD','它排在彼得后书之后、启示录之前','它排在约翰三书之后、启示录之前'),
('NUM','出埃及记说到会幕立起来，这卷书就接着说','出埃及记说到会幕立起来，利未记讲了会幕里的吩咐，这卷书就接着说'),
('REV','前头接着约翰的书信，这一卷摆在新约最后','前头是犹大书，这一卷摆在新约最后'),
('ZEC','整卷大半是夜间异象，说神没有忘记耶路撒冷','前八章里有好些夜间的异象，说神没有忘记耶路撒冷'),
('ZEC','往后第二章又提起准绳。','书里第二章，有人手拿准绳，要量耶路撒冷。'),
('ACT','给提阿非罗，那就是路加福音。','给提阿非罗；路加福音也是写给提阿非罗的。'),
('JUD','跟彼得后书二章多有平行，只是首尾的「保守」写得格外清楚。','首尾的「保守」写得格外清楚。'),
]
def bak(f):
    d=os.path.join(os.path.dirname(f),'_作者改前备份1224');os.makedirs(d,exist_ok=True);t=os.path.join(d,os.path.basename(f))
    if not os.path.exists(t): shutil.copy2(f,t)
def teo(b,mand):
    pr=f'书卷：{b}　这是卷首开场概述。请转写这一行（只输出「0|潮语」）：\n0|{mand}\n'
    for _ in range(3):
        r=subprocess.run(['claude','-p','--model','sonnet','--tools','','--no-session-persistence','--system-prompt',SYS],input=pr,capture_output=True,text=True,timeout=600,cwd='/tmp')
        m=re.search(r'^\s*0\s*[|｜]\s*(.+)$',r.stdout,re.M)
        if m and not re.search('[A-Za-z{}]',m.group(1)): return m.group(1).strip()
    raise SystemExit('潮语转写失败 '+b)
for b,old,new in FIX:
    n=[]
    f=f'{SOLO}/草稿/{b}1.txt';s=open(f,encoding='utf-8').read()
    if old in s: bak(f);open(f,'w',encoding='utf-8').write(s.replace(old,new,1));n.append('草稿')
    for g in glob.glob(f'{SOLO}/G稿/{b}1-*.md'):
        s=open(g,encoding='utf-8').read()
        if old in s: bak(g);open(g,'w',encoding='utf-8').write(s.replace(old,new,1));n.append('G稿')
    for t in glob.glob(f'{TEO}/{b}1-*.txt'):
        T=open(t,encoding='utf-8').read().split('\n')
        for i,l in enumerate(T):
            c=l.split('|')
            if len(c)>=5 and old in c[2]:
                c[2]=c[2].replace(old,new,1);c[1]=teo(b,c[2]);T[i]='|'.join(c);bak(t);open(t,'w',encoding='utf-8').write('\n'.join(T));n.append('潮语');break
    print(b,n)
