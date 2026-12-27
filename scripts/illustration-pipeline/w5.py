import json, sys, os
PATH = "/Users/joshua/Desktop/APP/TEMP/AskBible-TEMP/batchall/scenes5.jsonl"

def append(rows):
    bad = 0
    with open(PATH, "a", encoding="utf-8") as f:
        for r in rows:
            assert set(r.keys()) == {"book","chapter","title","scene","chk","refs"}, r.keys()
            n = len(r["scene"].split())
            cn_title = len(r["title"])
            cn_chk = len(r["chk"])
            flags = []
            if not (60 <= n <= 70): flags.append("scene_words=%d" % n)
            if cn_title > 10: flags.append("title=%d" % cn_title)
            if not (20 <= cn_chk <= 30): flags.append("chk=%d" % cn_chk)
            if flags:
                bad += 1
                print("WARN", r["book"], r["chapter"], flags)
            f.write(json.dumps(r, ensure_ascii=False) + "\n")
    print("appended %d rows, %d warnings" % (len(rows), bad))

if __name__ == "__main__":
    rows = json.load(open(sys.argv[1], encoding="utf-8"))
    append(rows)
