#!/usr/bin/env python3
"""检查 scenes8.jsonl 的 title/chk 中每段连续汉字是否在本章经文里出现（分段粗筛，人工判定）。"""
import json
import re

g = {(c["book"], c["chapter"]): c for c in json.load(open("/Users/joshua/Desktop/APP/TEMP/AskBible-TEMP/batchall/group8.json"))}


def chap(b, c):
    vo = g[(b, c)].get("versesObj") or {}
    return "".join(vo[x] for x in sorted(vo, key=lambda y: int(y)))


# 明显是普通叙述词/动词的组合，不是专名（人工整理，用于降噪）
STOP_SEGS = set("""""


""".split())


bad = []
for line in open("/Users/joshua/Desktop/APP/TEMP/AskBible-TEMP/batchall/scenes8.jsonl", encoding="utf8"):
    o = json.loads(line)
    t = chap(o["book"], o["chapter"])
    for field in ("title", "chk"):
        for seg in re.findall(r"[\u4e00-\u9fff]{2,}", o[field]):
            if seg in t:
                continue
            # 逐个 2 字窗口找缺失
            miss = [seg[i:i + 2] for i in range(len(seg) - 1) if seg[i:i + 2] not in t]
            if not miss:
                continue
            bad.append((o["book"], o["chapter"], field, seg, miss))

for b, c, f, seg, miss in bad:
    print(f"{b} {c} [{f}] 「{seg}」 缺: {miss}")
print("total", len(bad))
