"""卷首开场（概述）的定位：普通话草稿 / G稿 / 潮语全本稿 里「现在，咱们要来讲一卷新书」到转入正文的那几行。"""
import re,os,glob,json
SOLO=os.path.expanduser('~/Desktop/APP/圣经项目/01AskBible/audio/jianggu/solo')
TEO=os.path.expanduser('~/Desktop/APP/圣经项目/01AskBible/audio/jianggu/teochew/全本稿')
REPO=os.path.abspath(os.path.join(os.path.dirname(__file__),'..','..'))
TABLE=json.load(open(REPO+'/data/book-authorship.json',encoding='utf-8'))['books']
MARK='要来讲一卷'
END=re.compile(r'^(咱们先看|咱们先|咱们从头|咱们就从|咱们这就|好，书翻开|咱们接着|咱们翻开)')
def strip(l): return re.sub(r'\{[^}]*\}\s*$','',l).strip()
def span(lines,get=lambda l:l):
    s=[k for k,l in enumerate(lines) if MARK in get(l)]
    if not s: return None
    k=s[0]
    for j in range(k+1,min(k+16,len(lines))):
        t=get(lines[j])
        if t.startswith('## ') or t.startswith('一、') : return (k,j)
        if END.match(strip(t)): return (k,j+1)
    return None
def draft_lines(b):
    f=f'{SOLO}/草稿/{b}1.txt'
    if not os.path.exists(f): return None
    L=open(f,encoding='utf-8').read().split('\n')
    r=span(L)
    return (f,L,r)
VAGUE=re.compile(r'教会普遍认为|普遍认为|一般认为|历来认为|传统认为|传统上认为|据说|相传|有人认为|学者认为|通常认为|历来都说')
