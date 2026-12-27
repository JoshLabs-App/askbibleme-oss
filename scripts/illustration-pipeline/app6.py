import json,sys
rows = json.loads(sys.stdin.read())
path='scenes6.jsonl'
with open(path,'a') as f:
    for r in rows:
        f.write(json.dumps(r, ensure_ascii=False)+'\n')
print('appended', len(rows))
