import json, re

G = json.load(open("/Users/joshua/Desktop/APP/TEMP/AskBible-TEMP/batchall/group5.json", encoding="utf-8"))
V = {(it["book"], it["chapter"]): it["verses"] for it in G}
rows = []
for p in ["rows_a.json", "rows_b.json", "rows_c.json", "rows_d.json", "rows_e.json"]:
    rows += json.load(open(p, encoding="utf-8"))
D = {(r["book"], r["chapter"]): r for r in rows}

# English prop -> Chinese word(s) that must appear in the chapter's verse text
PROPS = [
 ("ash heap", ["炉灰","灰堆","灰中"]), ("ashes", ["炉灰","灰堆","灰中"]),
 ("tent", ["帐棚","帐幕","会幕","帐"]), ("flock", ["羊群","羊","群"]),
 ("herd", ["牛群","牲畜","牛"]), ("donkey", ["驴"]), ("camel", ["骆驼"]),
 ("arrows", ["箭"]), ("bow", ["弓"]), ("sword", ["刀","剑","刀剑"]), ("blade", ["刀","剑"]),
 ("spear", ["枪","矛"]), ("fire", ["火"]), ("flame", ["火","火焰"]), ("lamp", ["灯"]),
 ("gate", ["城门","门","关口"]), ("sea", ["海"]), ("mountain", ["山"]),
 ("rain", ["雨"]), ("snow", ["雪"]), ("hail", ["冰雹","雹"]), ("lightning", ["闪电","电"]),
 ("thunder", ["雷"]), ("serpent", ["蛇"]), ("eagle", ["鹰"]), ("bird", ["鸟","飞鸟"]),
 ("fish", ["鱼"]), ("vineyard", ["葡萄","葡萄树"]), ("grape", ["葡萄"]),
 ("fig", ["无花果"]), ("oil", ["油"]), ("silver", ["银"]), ("gold", ["金"]),
 ("copper", ["铜"]), ("iron", ["铁"]), ("well", ["井"]), ("potter", ["窑匠"]),
 ("clay", ["泥","土"]), ("wife", ["妻子","妻"]), ("children", ["儿女","孩子","儿女们"]),
 ("child", ["孩子","儿女","小子"]), ("servant", ["仆人","奴僕","奴仆","仆"]),
 ("friends", ["朋友","三友"]), ("eye", ["眼"]), ("hand", ["手"]),
 ("robe", ["衣","袍"]), ("cloak", ["衣","袍","披"]), ("city", ["城"]), ("town", ["城","邑"]),
 ("village", ["村","城"]), ("river", ["河","溪","川"]), ("stream", ["溪","河"]),
 ("rock", ["磐石","石","岩石"]), ("stone", ["石"]), ("dust", ["尘土","尘","土"]),
 ("bread", ["饼"]), ("wine", ["酒"]), ("lyre", ["琴","瑟"]), ("drum", ["鼓"]),
 ("mule", ["驴驹"]), ("heifer", ["母牛","牛犊"]), ("calf", ["牛犊","小牛"]),
 ("snare", ["网罗","网"]), ("trap", ["网罗","陷阱","网"]), ("pit", ["坑","陷坑"]),
 ("sand", ["沙"]), ("cloud", ["云"]), ("dew", ["露"]), ("ice", ["冰"]),
 ("field", ["田","地","田间"]), ("olive", ["橄榄"]), ("wheat", ["麦"]),
 ("reed", ["芦苇","蒲草","荻"]), ("lot", ["蒲草","草"]), ("spider", ["蛛","蜘蛛"]),
 ("necklace", ["项链","妆饰","妆饰物"]), ("priest", ["祭司"]), ("crocodile", ["鳄鱼"]),
 ("behemoth", ["河兽"]), ("raven", ["乌鸦"]), ("locust", ["蝗虫"]),
 ("lotus", ["莲","芴"]), ("chariot", ["车","铁车"]), ("wall", ["墙","垣"]),
 ("house", ["家","房屋","屋"]), ("gate of the city", ["城门"]),
 ("congregation", ["会众","全会众"]), ("elders", ["长老","官长","首领"]),
 ("dove", ["鸽子","斑鸠"]), ("bee", ["蜂"]), ("ant", ["蚂蚁"]),
 ("cinnamon", ["肉桂"]), ("almond", ["扁桃"]), ("hyssop", ["牛膝","香草"]),
]
flags = []
for (bk, ch), r in D.items():
    t = V.get((bk, ch), "")
    if not t:
        continue
    s = r["scene"].lower()
    for en, cns in PROPS:
        if en.lower() in s:
            if not any(c in t for c in cns):
                flags.append("%s %d  PROP-MISSING: %-16s (need %s)" % (bk, ch, en, "/".join(cns)))
seen = set()
for f in flags:
    if f in seen: continue
    seen.add(f); print(f)
print("flags:", len(seen))
