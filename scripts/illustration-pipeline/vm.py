import json,sys,re
d=json.load(open('group6.json'))
def get(b,c):
    for x in d:
        if x['book']==b and x['chapter']==int(c): return x
    return None
def verse_lines(x):
    out=[]
    for line in x['verses'].split('\n'):
        line=line.strip()
        if not line: continue
        m=re.match(r'^(\d+)\s+(.*)$', line, re.S)
        if m: out.append((int(m.group(1)), m.group(2)))
    return out
if __name__=='__main__':
    mode=sys.argv[1]
    if mode=='lm':
        for x in d:
            if len(sys.argv)>2 and x['book']!=sys.argv[2]: continue
            if len(sys.argv)>3 and x['chapter']!=int(sys.argv[3]): continue
            print(f"### {x['book']} {x['chapter']}")
            print(x['lm'])
    elif mode=='v':
        x=get(sys.argv[2],sys.argv[3])
        rng=sys.argv[4] if len(sys.argv)>4 else None
        a=b=None
        if rng:
            p=rng.split('-'); a=int(p[0]); b=int(p[1]) if len(p)>1 else a
        for n,t in verse_lines(x):
            if a is not None and not (a<=n<=b): continue
            print(n,t)
