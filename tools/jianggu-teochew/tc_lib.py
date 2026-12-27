# 潮语全本稿共用：取普通话稿行、潮语门禁
import re,os,glob,json
SOLO=os.path.expanduser('~/Desktop/APP/圣经项目/01AskBible/audio/jianggu/solo')
REPO=os.path.expanduser('~/Desktop/APP/圣经项目/01AskBible')
OUT=REPO+'/audio/jianggu/teochew/全本稿'
import sys;sys.path.insert(0,SOLO)
import books
CN=str.maketrans('','');
def find_md(ch):
    if ch=='PHM1': ch='PHM'
    for d in (SOLO+'/G稿',REPO+'/docs/story-scripts'):
        f=glob.glob(f'{d}/{ch}-*.md')
        if f: return f[0]
def bookname(ch):
    b=re.match(r'([1-3A-Z]{3})',ch).group(1);return books.N[b][0]
def src_rows(ch):
    """返回 [(kind,sec,text)]；kind: title / n（要转）/ v（经文朗读，原样）/ pause（静两秒标记，不输出行）"""
    f=find_md(ch);raw=open(f,encoding='utf-8').read()
    head,_,S=raw.partition('---\n')
    title=re.match(r'# (.+?) ——',head);rows=[('title','',title.group(1) if title else '')]
    sec='';scr=False;first=True
    for l in S.splitlines():
        l=l.strip()
        if not l: continue
        if l.startswith('## '):
            sec=l[3:];scr=sec.startswith(('经文','全篇朗读'));first=True;continue
        if l.startswith('（'):
            if '静' in l: rows.append(('pause',sec,''))
            continue
        l=re.sub(r'\{[^{}]*\}','',l)
        if scr and not l.startswith('下面是圣经原文'): rows.append(('v',sec,l))
        else: rows.append(('n',sec,l))
        first=False
    return f,rows
def norm(s): return re.sub(r'[^一-鿿0-9A-Za-z]','',s)
def vtext(t): return re.sub(r'（\d+(?:–\d+)? 节）$','',t).strip()
BAN=['孥囝','各位','孩子们','末了','上回','下回','历来都说','朋友们','大家好','王段','路佳']
def gate(ch,mand,teo):
    """mand=src_rows 里非 pause 的行 [(kind,sec,text)]；teo=对应潮语行 list[str]。返回问题列表。"""
    P=[]
    if len(mand)!=len(teo): return [f'行数不符 普通话{len(mand)} 潮语{len(teo)}']
    names=''
    pf=f'{SOLO}/{ch}/人名.txt'
    if os.path.exists(pf): names=open(pf,encoding='utf-8').read().strip().lstrip('*')
    allm=''.join(m[2] for m in mand);allt=''.join(teo)
    tt=0;tm=0;mk=0
    for i,((k,sec,m),t) in enumerate(zip(mand,teo)):
        tag=f'行{i}'
        if not t.strip(): P.append(tag+' 空行');continue
        if k=='v':
            if norm(t)!=norm(vtext(m)): P.append(tag+' 经文朗读行与和合本不一致：'+t[:20])
            continue
        # 引号内话必须原样保留
        for q in re.findall('“([^”]+)”|「([^」]+)」',m) and [a or b for a,b in re.findall('“([^”]+)”|「([^」]+)」',m)]:
            if norm(q) not in norm(t): P.append(tag+' 引号内原句被改/漏：'+q[:24])
        # 出处与书卷名、章节
        for r in re.findall(r'[一二三四五六七八九十百零两]+章[一二三四五六七八九十百零]*节?|第[一二三四五六七八九十百零]+节|[一二三四五六七八九十百]+到[一二三四五六七八九十百]+节',m):
            if r not in t: P.append(tag+' 出处/节数丢失：'+r)
        for bn in set(re.findall(r'(?:创世记|出埃及记|利未记|民数记|申命记|约书亚记|士师记|路得记|撒母耳记[上下]|列王纪[上下]|历代志[上下]|以斯拉记|尼希米记|以斯帖记|约伯记|诗篇|箴言|传道书|雅歌|以赛亚书|耶利米书|耶利米哀歌|以西结书|但以理书|何西阿书|约珥书|阿摩司书|俄巴底亚书|约拿书|弥迦书|那鸿书|哈巴谷书|西番雅书|哈该书|撒迦利亚书|玛拉基书|马太福音|马可福音|路加福音|约翰福音|使徒行传|罗马书|哥林多[前后]书|加拉太书|以弗所书|腓立比书|歌罗西书|帖撒罗尼迦[前后]书|提摩太[前后]书|提多书|腓利门书|希伯来书|雅各书|彼得[前后]书|约翰[一二三]书|犹大书|启示录)',m)):
            if bn not in t: P.append(tag+' 书名丢失：'+bn)
        n1=len(norm(m));n2=len(norm(t));tm+=n1;tt+=n2
        if n1>=12 and not(0.55<=n2/n1<=1.7): P.append(tag+f' 长度比{n2/n1:.2f}（疑漏/多）')
        nq=sum(len(norm(q)) for q in re.findall('“([^”]+)”',m))
        mf=re.sub('“[^”]*”|「[^」]*」','',m);tf=re.sub('“[^”]*”|「[^」]*」','',t)
        if re.search('小子们',mf) and not re.search('小子们呀',tf): P.append(tag+' 称呼要写「小子们呀」')
        if re.search('小子们(?!呀)',tf): P.append(tag+' 出现不带「呀」的「小子们」')
        mk+=len(re.findall('[介伊诐呾衹俺唔无佮乞食行]',t))
    free=''.join(re.sub('“[^”]*”|「[^」]*」','',t) for (k,_,_),t in zip(mand,teo) if k!='v')
    for w in BAN:
        if w in free: P.append('禁用词/误称：'+w)
    if re.search('[A-Za-z]',allt) : P.append('含拉丁字母/拼音')
    if re.search('[{}｜]|音效|念法',allt): P.append('含念法/音效提示')
    if re.search('[\U0001F300-\U0001FAFF☀-➿]',allt): P.append('含 Emoji')
    if re.search('教会普遍认为|一般认为|历来认为|据说|相传|有人认为',allm+allt): P.append('作者/背景用了模糊说法（要确定地写，见 data/book-authorship.json）')
    # 专名
    for n in re.split('[、，。；]',names):
        n=n.strip()
        if n and n in allm and n not in allt: P.append('专名丢失：'+n)
    # 概述开场
    if re.match(r'^[1-3]?[A-Z]+1$',ch) and not ch.startswith('PSA'):
        m1=[x for x in mand if x[0]=='n' and x[1].startswith('一、一卷新书')]
        if m1:
            ti=[t for (k,s,m),t in zip(mand,teo) if k=='n' and s.startswith('一、一卷新书')]
            if not re.match(r'^今下，俺欲来诐一卷新书，叫',ti[0]): P.append('卷首第一句须为「今下，俺欲来诐一卷新书，叫…」')
            ov=norm(''.join(ti))
            if re.search('小子们',''.join(ti)): P.append('概述不得带称呼')
            if len(ov)>240: P.append(f'概述超长{len(ov)}')
    # 像不像潮语
    if tm>300 and mk/tm*100<1.5: P.append(f'潮语特征词太少（每百字{mk/tm*100:.1f}），疑似没转')
    if allm and not(0.7<=len(norm(allt))/len(norm(allm))<=1.4): P.append('全章长度比异常')
    return P
