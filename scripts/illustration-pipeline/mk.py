import json,sys
def build(path,out):
    rows=json.load(open(path))
    res=[]
    for r in rows:
        sc=r['scene']
        parts=[p.strip() for p in sc.split('|')]
        cands=[parts[0]]
        for p in parts[1:]:
            cands.append(cands[-1]+' '+p)
        # also try dropping trailing part of base? no
        good=[c for c in cands if 60<=len(c.split())<=70]
        if good:
            # prefer the one closest to 65
            best=min(good,key=lambda c:abs(len(c.split())-65))
        else:
            # pick closest overall
            best=min(cands,key=lambda c:abs(len(c.split())-65))
        r['scene']=best.strip()
        w=len(r['scene'].split())
        res.append(r)
        print(r['book'],r['chapter'],'w',w,'OK' if 60<=w<=70 else 'BAD','|',r['title'][:8])
    with open(out,'w') as f:
        for r in res: f.write(json.dumps(r,ensure_ascii=False)+'\n')
    return res
if __name__=='__main__':
    build(sys.argv[1],sys.argv[2])
