import json,re,sys
sys.path.insert(0,'.')
from vm import get, verse_lines
rows=[json.loads(l) for l in open('scenes6.jsonl') if l.strip()]
# 1) refs range must correspond to an actual LM bullet section (or chapter first-last)
issues=[]
for r in rows:
    x=get(r['book'],r['chapter'])
    lm=x['lm']
    secs=re.findall(r'\*\*(\d+):(\d+)(?:-(\d+))?', lm)
    ranges=set()
    for a,b,c in secs:
        ranges.add((int(a),int(c) if c else int(b)))
    m=re.match(r'^[^\s]+ (\d+):(\d+)-(\d+)$', r['refs'])
    if not m:
        a,b=int(m.group(1)),int(m.group(2))
    else:
        a,b=int(m.group(2)),int(m.group(3))
    if (a,b) not in ranges:
        issues.append((r['book'],r['chapter'],'REF NOT AN LM SECTION',r['refs'],sorted(ranges)[:6]))
for i in issues: print(i)
print('total',len(issues))
