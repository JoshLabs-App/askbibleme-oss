import json, re, sys, collections

G = json.load(open("/Users/joshua/Desktop/APP/TEMP/AskBible-TEMP/batchall/group5.json", encoding="utf-8"))
V = {}
for it in G:
    V[(it["book"], it["chapter"])] = it["verses"]

rows = []
for p in ["rows_a.json", "rows_b.json", "rows_c.json", "rows_d.json", "rows_e.json"]:
    rows += json.load(open(p, encoding="utf-8"))

# ---- English name -> Chinese variants (search any) ----
EN2CN = {
 "Job":["约伯"], "Jesus":["耶稣"], "Joshua":["约书亚"], "Ark":["约柜"], "Jordan":["约旦"],
 "Israelite":["以色列人"], "Israel":["以色列"], "Jericho":["耶利哥"], "Jerusalem":["耶路撒冷"],
 "Ephesus":["以弗所"], "Levite":["利未"], "Levites":["利未"], "Timothy":["提摩太"],
 "Gilgal":["基利心","基连","吉勒歌"], "God":["神"], "Gath":["迦特"], "Shiloh":["示罗"],
 "Elihu":["以利胡"], "Reuben":["流便"], "Gad":["迦得"], "Manasseh":["玛拿西"],
 "Amorite":["亚摩利"], "Hebron":["希伯伦"], "Canaanite":["迦南"], "Dan":["但"],
 "Eliphaz":["以利法"], "Bildad":["比勒达"], "Uz":["乌斯"], "Capernaum":["迦百农"],
 "Philistine":["非利士"], "Judean":["犹大"], "Adam":["亚当"], "Achan":["亚干"],
 "Shinar":["示拿"], "Ai":["艾城"], "Gibeonite":["基遍"], "Gibeon":["基遍"],
 "Merom":["米伦"], "Bashan":["巴珊"], "Hermon":["黑门"], "Heshbon":["希实本"],
 "Moses":["摩西"], "Anakim":["亚衲基"], "Debir":["底伯拉"], "Othniel":["俄陀聂"],
 "Ephraim":["以法莲"], "Ephraimite":["以法莲"], "Zelophehad":["西罗非哈"],
 "Benjamin":["便雅悯"], "Judah":["犹大"], "Joseph":["约瑟"], "Laish":["莱伊"],
 "Shechem":["示剑"], "Temanite":["提曼"], "Shuhite":["书亚"], "Zophar":["琐斐"],
 "Naamathite":["拿玛"], "Buz":["布斯"], "Buzite":["布士"], "John":["约翰"],
 "Baptist":["施洗"], "Syrian":["叙利亚"], "Gethsemane":["客西马尼"], "Peter":["彼得"],
 "Golgotha":["哥尔哥亚","骷髅地"], "Salem":["撒冷"], "Gilead":["基列"],
 "Jabesh":["雅比斯"], "Bethlehem":["伯利恒"], "Gadite":["迦得"], "Philistines":["非利士"],
 "David":["大卫"], "Medeba":["米底巴"], "Asian":["亚细亚"], "Asia":["亚细亚"],
 "Minor":["小亚细亚"], "Levitical":["利未"], "Soldiers":["兵"],
}
COMMON = set("In On At From Before Outside Inside Near Across Beyond East Under Deep Among Beside Through Cold Dawn Three Two An The Before By With For Upon Into Against Near".split())

def chk_names(tok):
    return EN2CN.get(tok)

def maxmatch(seg, vocab):
    """segment seg using longest match into verse substrings; return unmatched chars"""
    i = 0
    unmatched = []
    seg = seg.strip()
    while i < len(seg):
        hit = None
        for L in range(min(6, len(seg)-i), 1, -1):
            sub = seg[i:i+L]
            if sub in vocab:
                hit = sub; break
        if hit:
            i += len(hit)
        else:
            unmatched.append(seg[i]); i += 1
    return "".join(unmatched)

report = []
for r in rows:
    key = (r["book"], r["chapter"])
    verses = V.get(key)
    if verses is None:
        report.append("NO VERSE TEXT %s %s" % key); continue
    # vocab: all substrings len>=2 of verse text (cap size)
    vocab = set()
    for L in range(2, 7):
        for i in range(len(verses)-L+1):
            vocab.add(verses[i:i+L])
    # 1) English proper names
    for w in re.findall(r'\b[A-Z][a-z]+\b', r["scene"]):
        if w in COMMON: continue
        cands = chk_names(w)
        if cands is None:
            report.append("%s %s  UNKNOWN-TOKEN: %s" % (r["book"], r["chapter"], w))
        elif not any(c in verses for c in cands):
            report.append("%s %s  NAME-NOT-VERSES: %s (%s)" % (r["book"], r["chapter"], w, "/".join(cands)))
    # 2) Chinese chk unmatched segments
    for seg in re.split(r"[；;，,、。：:\s]+", r["chk"]):
        seg = seg.strip()
        if not seg: continue
        um = maxmatch(seg, vocab)
        if um:
            report.append("%s %s  CHK-UNMATCHED: %s   <<in: %s>>" % (r["book"], r["chapter"], um, seg))

print(len(report), "flags")
for x in report: print(x)
