import json,re,sys
sys.path.insert(0,'.')
from vm import get, verse_lines
rows=[json.loads(l) for l in open('scenes6.jsonl') if l.strip()]
# curated proper names that must appear verbatim in the chapter verse text
KEY=['摩西','亚伦','法老','雅各','约瑟','以色列','埃及','叶忒罗','西坡拉','革舜','以利以谢','比撒列','亚何利亚伯',
 '亚伯拉罕','以撒','米利暗','玛拉','以琳','米甸','玛撒','米利巴','亚玛力','以利沙伯','撒迦利亚','约翰','马利亚',
 '耶稣','约瑟','以赛亚','以利沙','拿撒勒','迦百农','加里肋亚','革法林','加大','拉班','拿但业','别西卜','贝鲁',
 '帖撒罗尼迦','马其顿','亚该亚','雅典','腓立比','以弗所','西弗拉','普阿','百基拉','亚居拉','非比','歌罗珊','歌珊',
 '尼希米','参巴拉','多比雅','以斯拉','示玛雅','那','耶路撒冷','犹大','哈拿尼','尼哥德慕','撒该','亚古珥',
 '巴底买','亚伯拉罕','拉撒路','以扫','锡安山','以东','乌陵','土明','以弗得','亚伯','达','米利暗','参巴拉','多比雅',
 '尼哥','亚利马太','约瑟','亚利马','可西巴','腓利','罗马','希伯来','帖撒罗','以弗所','安提阿','哥罗尼',
 '巴比伦','尼尼微','所罗门','大卫','亚伯拉罕','摩押','亚捫','亚实突','夏琐','玛珥','以利沙','西罗亚',
 '珥拿','哈楠','以琳','亚利','安那','亚伯','庇哩','亚利','尼哥','革勒','提多','耶数','亚居',
]
issues=[]
for r in rows:
    b=r['book']; ch=r['chapter']
    x=get(b,ch)
    txt=''.join(t for n,t in verse_lines(x))
    blob=r['chk']+r['title']
    for nm in set(KEY):
        if nm in blob and nm not in txt:
            issues.append((b,ch,'NOT IN VERSE TEXT',nm))
for i in sorted(set(issues)): print(i)
print('total',len(set(issues)))
