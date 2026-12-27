import json, re

G = json.load(open("/Users/joshua/Desktop/APP/TEMP/AskBible-TEMP/batchall/group5.json", encoding="utf-8"))
V = {(it["book"], it["chapter"]): it["verses"] for it in G}
rows = []
for p in ["rows_a.json", "rows_b.json", "rows_c.json", "rows_d.json", "rows_e.json"]:
    rows += json.load(open(p, encoding="utf-8"))
D = {(r["book"], r["chapter"]): r for r in rows}

# English name -> acceptable Chinese surface forms in CUV
EN = {
 "Nathan":["拿单"], "Gentile":["外邦"], "Greek":["希利尼"], "Phoenician":["叙利非尼基","西顿"],
 "Syro":["叙利非尼基"], "Benjaminite":["便雅悯"], "Sea":["海"], "LORD":["耶和华"],
 "Philistines":["非利士"], "Ai":["艾城"], "Galilee":["加利利"], "Anakim":["亚衲基","亚衲族"],
 "Buz":["布西"], "Temanite":["提幔"], "Shuhite":["书亚"], "Naamathite":["拿玛"],
 "Ephraimite":["以法莲"], "Gadite":["迦得"], "Gilgal":["基利心","吉勒歌","吉甲"],
 "Gibeon":["基遍"], "Gibeonite":["基遍"], "Merom":["米伦"], "Bashan":["巴珊"],
 "Hermon":["黑门"], "Heshbon":["希实本"], "Medeba":["米底巴"], "Shinar":["示拿"],
 "Bethlehem":["伯利恒"], "Dan":["但"], "Achan":["亚干"], "Adam":["亚当"],
 "Job":["约伯"], "Jesus":["耶稣"], "Joshua":["约书亚"], "Ark":["约柜"], "Jordan":["约旦","约但"],
 "Israelite":["以色列人"], "Israel":["以色列"], "Jericho":["耶利哥"], "Jerusalem":["耶路撒冷"],
 "Ephesus":["以弗所"], "Levite":["利未"], "Levites":["利未"], "Timothy":["提摩太"],
 "Gilgal":["基利心","基连","吉勒歌","吉甲"], "God":["神"], "Gath":["迦特"], "Gezer":["基色","基士"], "Shiloh":["示罗"],
 "Elihu":["以利户","以利胡"], "Reuben":["流便"], "Gad":["迦得"], "Manasseh":["玛拿西"],
 "Amorite":["亚摩利"], "Hebron":["希伯伦","希伯仑"], "Canaanite":["迦南"], "Dan":["但"],
 "Eliphaz":["以利法"], "Bildad":["比勒达"], "Uz":["乌斯"], "Capernaum":["迦百农"],
 "Philistine":["非利士"], "Judean":["犹大"], "Adam":["亚当"], "Achan":["亚干"],
 "Shinar":["示拿"], "Ai":["艾城"], "Gibeonite":["基遍"], "Gibeon":["基遍"],
 "Merom":["米伦"], "Bashan":["巴珊"], "Hermon":["黑门"], "Heshbon":["希实本"],
 "Moses":["摩西"], "Anakim":["亚衲基","亚衲族"], "Debir":["底伯拉","底璧"], "Othniel":["俄陀聂"],
 "Ephraim":["以法莲"], "Ephraimite":["以法莲"], "Zelophehad":["西罗非哈"],
 "Benjamin":["便雅悯"], "Judah":["犹大"], "Joseph":["约瑟"], "Laish":["利善","莱伊"],
 "Shechem":["示剑"], "Temanite":["提幔"], "Shuhite":["书亚"], "Zophar":["琐法","琐斐"],
 "Naamathite":["拿玛"], "Buz":["布西"], "Buzite":["布西"], "John":["约翰"], "Baptist":["施洗"],
 "Syrian":["叙利亚"], "Syrophoenician":["叙利非尼基"], "Gethsemane":["客西马尼"], "Peter":["彼得"],
 "Golgotha":["哥尔哥亚","各各他","髑髅"], "Salem":["撒冷"], "Gilead":["基列"],
 "Jabesh":["雅比","雅比斯"], "Bethlehem":["伯利恒"], "Gadite":["迦得"], "Philistines":["非利士"],
 "David":["大卫"], "Medeba":["米底巴"], "Asian":["亚细亚"], "Asia":["亚细亚","亚西亚"],
 "Levitical":["利未"], "Solomon":["所罗门"], "Abishai":["亚比煞"], "Ahio":["亚希奥"],
 "Eleazar":["以利亚撒"], "Phinehas":["非尼哈"], "Moses":["摩西"], "Nimrod":["挪亚","宁录"],
 "Ram":["兰","拉姆"], "Shittim":["示提","西提"], "Abel":["亚伯"], "Enoch":["以诺"],
 "Noah":["挪亚"], "Sarah":["撒拉"], "Hagar":["夏甲"], "Lot":["罗得"], "Isaac":["以撒"],
 "Jacob":["雅各"], "Joseph":["约瑟"], "Moses":["摩西"], "Aaron":["亚伦"], "Samson":["参孙"],
 "Delilah":["大利拉"], "Goliath":["歌利亚"], "David":["大卫"], "Saul":["扫罗"], "Solomon":["所罗门"],
 "Rehoboam":["罗波安"], "Ahab":["亚哈"], "Jehu":["耶户"], "Elijah":["以利亚"], "Elisha":["以利沙"],
 "Ezekiel":["以西结"], "Daniel":["但以理"], "Ezra":["以斯拉"], "Nehemiah":["尼希米"],
 "Esther":["以斯帖"], "Mordecai":["末底改"], "Job":["约伯"],
}
CH = {
 "约伯":"Job","以利法":"Eliphaz","比勒达":"Bildad","琐法":"Zophar","琐斐":"Zophar","以利户":"Elihu",
 "提幔":"Temanite","拿玛":"Naamathite","布西":"Buz","所罗门":"Solomon","提摩太":"Timothy",
 "以弗所":"Ephesus","西罗非哈":"Zelophehad","以利亚撒":"Eleazar","非尼哈":"Phinehas",
 "俄陀聂":"Othniel","押撒":"Achsah","耶路撒冷":"Jerusalem","耶利哥":"Jericho","示罗":"Shiloh",
 "基利心":"Gilgal","吉甲":"Gilgal","底伯拉":"Debir","底璧":"Debir","利善":"Laish","莱伊":"Laish",
 "雅比":"Jabesh","伯利恒":"Bethlehem","米底巴":"Medeba","亚衲基":"Anakim","亚衲族":"Anakim",
 "拿伯":"Naboth","亚利玛":"Almah","基士":"Kish","耶斯列":"Jezreel","拿士":"Naboth",
}

def en_ok(w, t):
    return any(c in t for c in EN.get(w, []))

print("=== SCENE-side English names not attested in the chapter's verse text ===")
for (bk, ch), r in sorted(D.items()):
    t = V.get((bk, ch), "")
    if not t:
        print("NO TEXT", bk, ch); continue
    for w in sorted(set(re.findall(r'\b[A-Z][a-z]+\b', r["scene"]))):
        if w in EN and not en_ok(w, t):
            print("  %-4s %-3d  %-14s   <<%s>>" % (bk, ch, w, r["title"]))

print()
print("=== CHK-side Chinese names not attested ===")
for (bk, ch), r in sorted(D.items()):
    t = V.get((bk, ch), "")
    for cn, en in CH.items():
        if cn in r["chk"] and cn not in t:
            print("  %-4s %-3d  %-8s   <<%s>>" % (bk, ch, cn, r["chk"]))
