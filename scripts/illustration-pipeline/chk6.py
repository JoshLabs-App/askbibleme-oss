import json,sys,re
path=sys.argv[1] if len(sys.argv)>1 else 'scenes6.jsonl'
rows=[]
for i,l in enumerate(open(path)):
    l=l.strip()
    if not l: continue
    try: rows.append((i+1,json.loads(l)))
    except Exception as e: print('PARSE FAIL line',i+1,e)
bad=0
for ln,r in rows:
    w=len(r['scene'].split())
    tl=len(r['title']); cl=len(r['chk'])
    flag=''
    if not (60<=w<=70): flag+=f' WORDS={w}'
    if tl>10: flag+=f' TITLE={tl}'
    if not (20<=cl<=30): flag+=f' CHK={cl}'
    if flag: bad+=1; print(f"L{ln} {r['book']} {r['chapter']}{flag}")
print('total rows',len(rows),'issues',bad)
