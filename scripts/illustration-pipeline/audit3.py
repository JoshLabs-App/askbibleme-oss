import json,re,sys
sys.path.insert(0,'.')
from vm import get, verse_lines
rows=[json.loads(l) for l in open('scenes6.jsonl') if l.strip()]
issues=[]
# Build set of all chinese chars present in chapter verse text
for r in rows:
    b=r['book']; ch=r['chapter']
    x=get(b,ch)
    txt=''.join(t for n,t in verse_lines(x))
    chk=r['chk']
    # extract chinese proper-noun-like tokens (2-4 chars) from chk
    toks=re.findall(r'[\u4e00-\u9fff]{2,5}', chk)
    for t in set(toks):
        # look for it in verse text, allowing substring
        if t not in txt:
            # try shorter prefix
            if not any(t[:k] in txt for k in range(len(t),1,-1)):
                issues.append((b,ch,'CHK-NAME?',t))
for i in sorted(set(issues)): print(i)
print('total',len(set(issues)))
