import json, sys
for path in sys.argv[1:]:
    rows = json.load(open(path, encoding="utf-8"))
    for r in rows:
        n = len(r["scene"].split())
        t = len(r["title"]); c = len(r["chk"])
        bad = []
        if not (60 <= n <= 70): bad.append("W=%d" % n)
        if t > 10: bad.append("T=%d" % t)
        if not (20 <= c <= 30): bad.append("C=%d" % c)
        if bad:
            print(r["book"], r["chapter"], " ".join(bad))
print("done")
