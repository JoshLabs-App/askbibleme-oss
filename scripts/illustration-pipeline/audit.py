import json,re,sys
sys.path.insert(0,'.')
from vm import get, verse_lines
rows=[json.loads(l) for l in open('scenes6.jsonl') if l.strip()]
issues=[]
# 1. forbidden: depictions of God in human form
bad_god=[r'\bGod (?:in|as|appears|stands|speaks|watches)\b', r'\bJehovah (?:stands|appears|comes down|speaks)\b',
         r'\bgod.{0,20}\bhuman form\b', r'\bface of God\b', r'\bGod.{0,15}\bfigure\b']
# 2. modern objects
modern=['gun','rifle','machine','automobile','car ','electric','light bulb','telephone','aircraft','plane ',
        'railway','railroad','telescope','microscope','newspaper','camera','screenshot','wireless','piano ','steel']
# 3. emoji / unicode symbols
emoji=re.compile('[\U0001F300-\U0001FAFF\u2600-\u27BF\uFE0F]')
# 4. named people not in chapter
NAMES={
 'EXO':['摩西','亚伦','法老','雅各','约瑟','以色列','埃及','叶忒罗','西坡拉','革舜','以利以谢','比撒列','亚何利亚伯','亚伯拉罕','以撒','米利暗','玛拉','以琳','米甸','尼希米'],
 'LUK':['耶稣','马利亚','约瑟','以利沙伯','撒迦利亚','约翰','西门','彼得','保罗','抹大拉','马利亚','亚伯拉罕','以撒','雅各','希律','法利赛','撒该','尼哥德慕','亚古珥'],
 'ROM':['保罗','亚伯拉罕','基督','耶稣','罗马','以弗所','尼希米'],
 'NEH':['尼希米','参巴拉','多比雅','以斯拉','耶路撒冷','犹大','哈拿尼'],
 'PRO':['耶和华','神'],
 '1TH':['保罗','西拉','提摩太','帖撒罗尼迦','马其顿','亚该亚','雅典'],
 '2JN':['长老','太太','基督'],
 'EPH':['保罗','以弗所','外邦人','犹太'],
 'PHP':['保罗','腓立比','提摩太','以巴弗提','腓利'],
 'OBA':['以东','以扫','雅各','犹大','锡安山','耶路撒冷','耶和华'],
}
for r in rows:
    ch=r['chapter']; b=r['book']
    sc=r['scene']
    x=get(b,ch)
    txt=' '.join(t for n,t in verse_lines(x))
    # God in human form check
    for pat in bad_god:
        if re.search(pat, sc, re.I): issues.append((b,ch,'GOD FORM?',pat))
    for m in modern:
        if m in sc.lower(): issues.append((b,ch,'MODERN?',m))
    if emoji.search(sc+r['title']+r['chk']): issues.append((b,ch,'EMOJI',''))
    if re.search(r'\bclose[- ]?up\b|\bportrait\b|\bcloseup\b', sc, re.I): issues.append((b,ch,'CLOSEUP',''))
    # named people in scene must be findable in chapter text (allow transliteration pairs)
    if b in NAMES:
        for nm in NAMES[b]:
            if nm in sc:
                # nm must appear in verse text OR be a generic reference
                if nm not in txt and nm not in ('神','耶和华'):
                    # check first char/partial
                    if not any(nm[0] in t for t in [txt]):
                        issues.append((b,ch,'NAME NOT IN TEXT',nm))
for i in issues: print(i)
print('total issues',len(issues))
