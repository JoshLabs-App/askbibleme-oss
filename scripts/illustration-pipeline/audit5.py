import json,re
rows=[json.loads(l) for l in open('scenes6.jsonl') if l.strip()]
BOOKS=['创世记','出埃及记','利未记','民数记','申命记','约书亚记','士师记','路得记','撒母耳记上','撒母耳记下',
'列王纪上','列王纪下','历代志上','历代志下','以斯拉记','尼希米记','以斯帖记','约伯记','诗篇','箴言','传道书','雅歌',
'以赛亚书','耶利米书','耶利米哀歌','以西结书','但以理书','何西阿书','约珥书','阿摩司书','俄巴底亚书','约拿书',
'弥迦书','那鸿书','哈巴谷书','西番雅书','哈该书','撒迦利亚书','玛拉基书','马太福音','马可福音','路加福音','约翰福音',
'使徒行传','罗马书','哥林多前书','哥林多后书','加拉太书','以弗所书','腓立比书','歌罗西书','帖撒罗尼迦前书',
'帖撒罗尼迦后书','提摩太前书','提摩太后书','提多书','腓利门书','希伯来书','雅各书','彼得前书','彼得后书','约翰一书',
'约翰二书','约翰三书','犹大书','启示录']
bad=[]
for r in rows:
    m=re.match(r'^([\u4e00-\u9fff]+) (\d+):(\d+)(-(\d+))?$', r['refs'])
    if not m: bad.append((r['book'],r['chapter'],'REF FORMAT',r['refs'])); continue
    if m.group(1) not in BOOKS: bad.append((r['book'],r['chapter'],'REF BOOK',m.group(1)))
    ch=int(m.group(2))
    if ch!=r['chapter']: bad.append((r['book'],r['chapter'],'REF CH',r['refs']))
    a=int(m.group(3)); b=int(m.group(5)) if m.group(5) else a
    # verse range must be within chapter (approx max verse count per book)
    MAX={'EXO':40,'LUK':56,'NEH':13,'PRO':35,'ROM':16,'1TH':5,'2JN':1,'EPH':6,'PHP':4,'OBA':1}
    lim=MAX.get(r['book'],999)
    if b>lim or a>b: bad.append((r['book'],r['chapter'],'REF RANGE',r['refs']))
    if len(r['title'])>10: bad.append((r['book'],r['chapter'],'TITLE LEN',r['title']))
for x in bad: print(x)
print('total',len(bad))
