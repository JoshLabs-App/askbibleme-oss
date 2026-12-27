#!/usr/bin/env python3
"""
找出「这张图不是用现在这版文案画的」的已生成 PNG 并删除，让流水线重画。

判据（按可靠度）：
  1. 有 png/<id>.hash（出图时记的文案指纹）→ 直接比指纹，不同就是图文不一致。
  2. 没有指纹（早期出的图）：
     a. 图的 mtime 不早于「该章最终文案所在文件」的 mtime → 出图时文案已是现在这版 → 保留。
     b. 否则退回旧稿比对：旧稿内容与最终稿相同 → 图画的就是这版 → 保留；不同 → 重画。

删除时连带：
  - 删 png / .hash / webp / 缩略图
  - 从 uploaded.json 移除（这张图线上不算数）
  - r2-versions.json 版本号 +1（重画要换新文件名，同名会被 CDN 缓存住）

用法：
  python3 check-stale.py            # 只报告
  python3 check-stale.py --delete   # 报告并删除
"""
import json, os, glob, re, sys, hashlib
from collections import Counter

DIR = "/Users/joshua/Desktop/APP/TEMP/AskBible-TEMP/batchall"
os.chdir(DIR)


def load_scenes():
    """最终稿：每章取 mtime 最新的那份；同时记住它来自哪个文件、那个文件何时改的"""
    best = {}
    for f in glob.glob("scenes*.jsonl"):
        mt = os.path.getmtime(f)
        for line in open(f):
            line = line.strip()
            if not line:
                continue
            try:
                o = json.loads(line)
            except Exception:
                continue
            if not o.get("scene"):
                continue
            k = (o["book"], o["chapter"])
            p = best.get(k)
            if p is None or mt >= p[0]:
                best[k] = (mt, o["scene"], f)
    return best


best = load_scenes()
final = {k: v[1] for k, v in best.items()}

# 旧稿：出图当时在用的那版（*.jsonl.bak）
bak = {}
for f in glob.glob("scenes*.jsonl.bak"):
    for line in open(f):
        line = line.strip()
        if not line:
            continue
        try:
            o = json.loads(line)
        except Exception:
            continue
        if o.get("scene"):
            bak[(o["book"], o["chapter"])] = o["scene"]


def sid_hash(scene):
    return hashlib.sha1(scene.encode("utf-8")).hexdigest()[:12]


stale = []
for f in glob.glob("png/*.png"):
    b = os.path.basename(f)[:-4]
    m = re.match(r"^(.*?)(\d{1,3})$", b)  # 书卷号可能带数字（1CH、2KI…）
    if not m:
        continue
    book, ch = m.group(1), int(m.group(2))
    info = best.get((book, ch))
    if info is None:
        continue
    scene_mt, scene, scene_file = info
    hf = f + ".hash"
    if os.path.exists(hf):
        if open(hf, encoding="utf-8").read().strip() != sid_hash(scene):
            stale.append((book, ch, "文案变了"))
        continue
    # 没有指纹：图出在文案定稿之后 → 那时用的就是现在这版 → 保留
    if os.path.getmtime(f) >= scene_mt:
        continue
    # 图出在文案定稿之前 → 看旧稿内容是否与最终稿相同
    old = bak.get((book, ch))
    if old is not None and old == scene:
        continue
    stale.append((book, ch, "出图时文案不同"))

print(f"正本章数 {len(final)} · 已出图 {len(glob.glob('png/*.png'))} · 要重画 {len(stale)}")
if stale:
    print(Counter(b for b, _, _ in stale).most_common())
    print("样例:", [f"{b}:{c}" for b, c, _ in stale[:25]])

if "--delete" in sys.argv and stale:
    for book, ch, _ in stale:
        b = f"{book}{ch:02d}"
        for p in (f"png/{b}.png", f"png/{b}.png.hash", f"webp/{b}.webp", f"webp/thumbs/{b}.webp"):
            if os.path.exists(p):
                os.remove(p)
    up_path = "uploaded.json"
    if os.path.exists(up_path):
        up = json.load(open(up_path))
        for book, ch, _ in stale:
            up.pop(f"{book}{ch:02d}", None)
        json.dump(up, open(up_path, "w"))
    vers_path = "r2-versions.json"
    vers = json.load(open(vers_path)) if os.path.exists(vers_path) else {}
    for book, ch, _ in stale:
        b = f"{book}{ch:02d}"
        cur = vers.get(b, "")
        n = int(cur[2:]) if cur.startswith("-v") and cur[2:].isdigit() else 1
        vers[b] = f"-v{n + 1}"
    json.dump(vers, open(vers_path, "w"))
    print(f"已删除 {len(stale)} 张，会按新文案重画并换文件名")
