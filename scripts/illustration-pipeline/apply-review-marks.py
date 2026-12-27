#!/usr/bin/env python3
"""
apply-review-marks.py — 把 JOSHUA 在反审页勾的标记回流到流水线。

反审页（make-review.mjs 生成的 review/<BOOK>.html）把标记存在浏览器
localStorage，key = 'askbible-illust-review-v1'，值是一个 **扁平映射**：

    { "PSA07": "redraw", "PSA08": "pass", "PSA09": "drop", ... }

  · id = 书卷代号 + 两位章号（data-id，形如 PSA07 / 2PE01），**不是** gen-PSA07
  · 值 = 三选一：pass（通过）/ redraw（需重画）/ drop（下架）

页面「导出标记」按钮复制出来的是这样一个 JSON：

    {
      "at": "2026-12-21T06:20:00.000Z",
      "marked": { "PSA07": "redraw", ... },           # 全站标记（id → 三选一）
      "needAction": [ {id, book, chapter, verdict, title}, ... ]  # 只有需重画/下架
    }

本脚本吃这个 JSON（或只有 marked 的简版），把标记变成流水线动作：

  redraw（需重画）—— 删除语义与 check-stale.py 完全一致
      删 png/<id>.png、png/<id>.png.hash、webp/<id>.webp、webp/thumbs/<id>.webp
      从 uploaded.json 移除（这张图线上不算数，等重画后再上传）
      r2-versions.json 该 id 版本 +1（换 R2 文件名，避开 CDN 缓存住旧图）
      **换 seed**：同一份文案 + 同一个 seed 会重画出**同一张坏图**，重画就白费了。
      所以给该章换一个 seed：累计偏移记在 reseed.json（第一次 +100000、
      第二次 +200000、第三次 +300000……），build-jobs.mjs 把它加到 seed 上。
      偏移只在「人工标记」时才变，流水线自己重跑不会让 seed 漂（不来回不定）。
      没被标记的章 seed 一个字节都不变。
      幂等保护：本地已经没图（上一轮删掉还没重画出来）时不再重复加偏移。

  drop（下架）
      删 png/<id>.png(.hash)、webp/<id>.webp、webp/thumbs/<id>.webp
      png 挪到 png-dropped/ 留底
      从 uploaded.json 移除 → build-extra.mjs 只认 uploaded[localId]，
      所以这一章不再进线上数据。**不手改仓库里的 extra.json**：上架循环
      run-ship.sh 会跑 build-extra.mjs 重建它，再提交发布。
      记进 dropped.json → build-jobs.mjs 不再排它，不会被重新画出来
      （webp 也一并删掉，免得 upload-r2.mjs 再传一遍、又塞回 uploaded.json）

  pass（通过）
      记进 review-passed.json（id → {at, book, chapter, title}），便于统计

用法：
    python3 apply-review-marks.py --marks <标记.json>             # 计划模式（默认，只报告）
    python3 apply-review-marks.py --marks <标记.json> --dry       # 同上
    python3 apply-review-marks.py --marks <标记.json> --confirm    # 真执行（删文件/改清单）
    python3 apply-review-marks.py --marks <标记.json> --base <目录>  # 在别的目录演练

安全默认：**不给 --confirm 一律不动任何文件**（只打印计划）。加了 --confirm
也是先打印计划、再执行，方便核对。

注意：审阅页的勾选状态存在浏览器里、不会自己消失，所以同一个 id 被勾了
「需重画」之后，JOSHUA 之后每次导出都会带上它。每导出一轮，该章就再删一次
图、seed 再加一档 —— 每次人工重画都真的换一张图，但也意味着导出几轮就会
多画几张。要只重画某几章，先在页面上把别的勾取消。
"""
import argparse
import hashlib
import json
import os
import re
import shutil
import sys
from datetime import datetime, timezone
from pathlib import Path

SEED_STEP = 100000          # 每次人工重画换一个 seed，偏移 +100000
VERDICTS = ("pass", "redraw", "drop")
APPLIED_FILE = "review-marks-applied.json"   # 已应用过的标记文件指纹（防重复应用）
RESEED_FILE = "reseed.json"                 # id → {offset, sha, at, verdict}
DROPPED_FILE = "dropped.json"               # id → {at, book, chapter, title}
PASSED_FILE = "review-passed.json"          # id → {at, book, chapter, title}
DROP_KEEP_DIR = "png-dropped"               # 下架的图挪这里留底
GENESIS_SOURCE = "genesis50-source.jsonl"   # 创世记 50 章的文案（正本 data/read-illustrations-genesis-scenes.jsonl）
GENESIS_ACTIVE = "scenes-genesis.jsonl"     # 要重画的创世记章才搬进来；scenes*.jsonl 里有的章都会被出图


# ── 小工具 ──────────────────────────────────────────────────────────────────
def load_json(path, default):
    p = Path(path)
    if not p.exists():
        return default
    try:
        data = json.loads(p.read_text(encoding="utf-8"))
        return data if isinstance(data, type(default)) else default
    except Exception:
        return default


def save_json(path, data):
    """原子写（先写 .tmp 再 replace），避免和上传/上架循环撞出半个 JSON。"""
    p = Path(path)
    tmp = p.with_name(p.name + ".tmp")
    tmp.write_text(json.dumps(data, ensure_ascii=False), encoding="utf-8")
    os.replace(tmp, p)


def sha1_file(path):
    p = Path(path)
    if not p.exists():
        return None
    h = hashlib.sha1()
    with open(p, "rb") as fh:
        for chunk in iter(lambda: fh.read(1 << 20), b""):
            h.update(chunk)
    return h.hexdigest()


def norm_id(raw):
    """标记里的 id 归一：去掉 gen- 前缀、转大写。"""
    s = str(raw).strip()
    if s.lower().startswith("gen-"):
        s = s[4:]
    return s.upper()


def adopt_genesis(base, lid):
    """创世记的图是早先单独画的，文案平时不在 scenes*.jsonl 里（放进来就会整批重画）。
    某章要重画时才搬进来，之后和别的卷完全一样。返回是否真的搬了。"""
    if not re.fullmatch(r"GEN\d{2}", lid):
        return False
    chapter = int(lid[3:])
    active, source = base / GENESIS_ACTIVE, base / GENESIS_SOURCE

    def rows(p):
        if not p.exists():
            return []
        return [json.loads(l) for l in p.read_text(encoding="utf-8").splitlines() if l.strip()]

    have = rows(active)
    if any(r["chapter"] == chapter for r in have):
        return False
    row = next((r for r in rows(source) if r["chapter"] == chapter), None)
    if row is None:
        raise SystemExit(f"找不到 {lid} 的文案（{source}），这份标记先不应用")
    tmp = active.with_name(active.name + ".tmp")
    tmp.write_text("".join(json.dumps(r, ensure_ascii=False) + "\n" for r in [*have, row]), encoding="utf-8")
    os.replace(tmp, active)
    return True


def now_iso():
    return datetime.now(timezone.utc).isoformat(timespec="seconds").replace("+00:00", "Z")


def load_scenes(base):
    """id → {book, chapter, title}（从最终文案 scenes*.jsonl 取）"""
    meta = {}
    for f in [base / GENESIS_SOURCE, *sorted(base.glob("scenes*.jsonl"))]:
        if not f.exists():
            continue
        for line in f.read_text(encoding="utf-8").splitlines():
            line = line.strip()
            if not line:
                continue
            try:
                r = json.loads(line)
            except Exception:
                continue
            if not r.get("book") or r.get("chapter") is None:
                continue
            lid = f"{r['book']}{str(r['chapter']).zfill(2)}"
            meta[lid] = {"book": r["book"], "chapter": r["chapter"], "title": r.get("title", "")}
    return meta


def parse_marks(path):
    """吃导出标记 JSON（或简版 marked），返回 (marks, raw_payload, 文件sha1)。"""
    text = Path(path).read_text(encoding="utf-8")
    data = json.loads(text)
    marks = {}
    if isinstance(data, dict):
        src = data.get("marked")
        if isinstance(src, dict):
            for k, v in src.items():
                marks[norm_id(k)] = str(v).strip().lower()
        elif isinstance(data.get("needAction"), list):
            for it in data["needAction"]:
                if isinstance(it, dict) and it.get("id"):
                    marks[norm_id(it["id"])] = str(it.get("verdict", "")).strip().lower()
        else:
            # 简版：{ "PSA07": "redraw", ... }
            for k, v in data.items():
                if isinstance(v, str):
                    marks[norm_id(k)] = v.strip().lower()
    elif isinstance(data, list):
        for it in data:
            if isinstance(it, dict) and it.get("id"):
                marks[norm_id(it["id"])] = str(it.get("verdict", "")).strip().lower()
    return marks, data, hashlib.sha1(text.encode("utf-8")).hexdigest()


def bump_version(versions, lid):
    """跟 check-stale.py / detect-bad-images.py 同一套换名语义。"""
    cur = versions.get(lid, "")
    n = int(cur[2:]) if isinstance(cur, str) and cur.startswith("-v") and cur[2:].isdigit() else 1
    versions[lid] = f"-v{n + 1}"
    return versions[lid]


# ── 主流程 ──────────────────────────────────────────────────────────────────
def main():
    ap = argparse.ArgumentParser(description="把反审页的标记回流到流水线")
    ap.add_argument("--marks", required=True, help="导出的标记 JSON 路径")
    ap.add_argument("--dry", action="store_true", help="只报告（默认行为）")
    ap.add_argument("--confirm", action="store_true", help="真执行")
    ap.add_argument("--base", default=str(Path(__file__).resolve().parent),
                    help="流水线目录（默认脚本所在目录）")
    args = ap.parse_args()

    base = Path(args.base).resolve()
    plan_only = args.dry or not args.confirm

    marks, raw, file_sha = parse_marks(args.marks)
    unknown = {k: v for k, v in marks.items() if v not in VERDICTS}
    marks = {k: v for k, v in marks.items() if v in VERDICTS}

    uploaded = load_json(base / "uploaded.json", {})
    versions = load_json(base / "r2-versions.json", {})
    reseed = load_json(base / RESEED_FILE, {})
    dropped = load_json(base / DROPPED_FILE, {})
    passed = load_json(base / PASSED_FILE, {})
    applied = load_json(base / APPLIED_FILE, {})
    scenes = load_scenes(base)

    print(f"标记文件：{args.marks}")
    if isinstance(raw, dict) and raw.get("at"):
        print(f"  导出时间：{raw['at']}")
    print(f"  文件指纹：{file_sha[:12]}  标记条数：{len(marks)}")
    if unknown:
        print(f"  ⚠ 认不出的判定值（已忽略）：{unknown}")
    if file_sha in applied:
        print("  ⚠ 这个标记文件内容与已应用过的某次完全相同（指纹相同）。")

    redraw = sorted(i for i, v in marks.items() if v == "redraw")
    drop = sorted(i for i, v in marks.items() if v == "drop")
    pas = sorted(i for i, v in marks.items() if v == "pass")
    print(f"  需重画 {len(redraw)} · 下架 {len(drop)} · 通过 {len(pas)}\n")

    # ── 计划 ────────────────────────────────────────────────────────────────
    actions = []
    for lid in redraw:
        png = base / "png" / f"{lid}.png"
        hashf = base / "png" / f"{lid}.png.hash"
        webp = base / "webp" / f"{lid}.webp"
        thumb = base / "webp" / "thumbs" / f"{lid}.webp"
        fp = sha1_file(png) or sha1_file(webp)
        rec = reseed.get(lid) or {}
        old_off = int(rec.get("offset", 0) or 0)
        had = [p for p in (png, hashf, webp, thumb) if p.exists()]
        online = lid in uploaded
        # 幂等保护：本地已经没图、也还没重画出来 → 上一轮的删除还在生效，
        # 这一轮不再重复加偏移（否则同一个标记被导出两次就多跳一档 seed）。
        pending = (not had) and (not online) and old_off > 0
        new_off = old_off if pending else old_off + SEED_STEP
        new_ver = bump_version(dict(versions), lid) if (had or online) else versions.get(lid, "")
        actions.append({
            "kind": "redraw", "id": lid, "files": had,
            "remove_uploaded": online,
            "old_ver": versions.get(lid, ""), "new_ver": new_ver,
            "old_off": old_off, "new_off": new_off, "fp": fp,
            "pending": pending, "bump_ver": bool(had or online),
        })

    for lid in drop:
        png = base / "png" / f"{lid}.png"
        hashf = base / "png" / f"{lid}.png.hash"
        webp = base / "webp" / f"{lid}.webp"
        thumb = base / "webp" / "thumbs" / f"{lid}.webp"
        actions.append({
            "kind": "drop", "id": lid,
            "files": [p for p in (png, hashf, webp, thumb) if p.exists()],
            "remove_uploaded": lid in uploaded,
            "already": lid in dropped,
        })

    for lid in pas:
        actions.append({"kind": "pass", "id": lid, "files": [], "already": lid in passed})

    for a in actions:
        info = scenes.get(a["id"], {})
        print(f"· {a['id']:<8} {a['kind']:<7} {info.get('book','')} {info.get('chapter','')} {info.get('title','')}")
        if a["kind"] == "redraw":
            print(f"    删文件 {len(a['files'])} 个" + ("" if a["files"] else "（本地没有图）"))
            print(f"    uploaded.json：{'移除' if a['remove_uploaded'] else '本来就没有'}")
            if a["bump_ver"]:
                print(f"    R2 文件名：{a['old_ver'] or '(无)'} → {a['new_ver']}")
            else:
                print("    R2 文件名：不变（没图也没上线记录）")
            if a["pending"]:
                print(f"    seed 偏移：{a['old_off']} → {a['new_off']}（上一轮删的还没重画出来，不重复加）")
            else:
                print(f"    seed 偏移：{a['old_off']} → {a['new_off']}（换 seed，重画一张不同的）")
        elif a["kind"] == "drop":
            print(f"    删文件 {len(a['files'])} 个" + ("" if a["files"] else "（本地没有图）"))
            print(f"    uploaded.json：{'移除' if a['remove_uploaded'] else '本来就没有'}")
            print(f"    dropped.json：{'已在清单里' if a['already'] else '新增'}（不再重画）")
        else:
            print(f"    review-passed.json：{'已在清单里' if a['already'] else '新增'}")

    if not actions:
        print("没有要处理的标记。")
        return 0

    if plan_only:
        print("\n（计划模式：没有改任何文件。要真执行加 --confirm）")
        return 0

    # ── 执行 ────────────────────────────────────────────────────────────────
    print("\n── 执行 ──")
    up_changed = ver_changed = reseed_changed = dropped_changed = passed_changed = False
    keep_dir = base / DROP_KEEP_DIR

    for a in actions:
        lid = a["id"]
        if a["kind"] == "redraw":
            if adopt_genesis(base, lid):
                print(f"  {lid} 文案搬进出图清单")
            for p in a["files"]:
                p.unlink(missing_ok=True)
            if a["remove_uploaded"]:
                uploaded.pop(lid, None)
                up_changed = True
            if a["bump_ver"]:
                versions[lid] = a["new_ver"]
                ver_changed = True
            rec = dict(reseed.get(lid) or {})
            rec["offset"] = a["new_off"]
            if a["fp"]:
                rec["sha"] = a["fp"]      # 记住被否掉的那张图的指纹
            rec["verdict"] = "redraw"
            rec["at"] = now_iso()
            reseed[lid] = rec
            reseed_changed = True
            print(f"✓ 重画 {lid}：删图 {len(a['files'])} 个 · 换名 {a['new_ver']} · seed 偏移 {a['new_off']}")
        elif a["kind"] == "drop":
            png = base / "png" / f"{lid}.png"
            if png.exists():
                keep_dir.mkdir(parents=True, exist_ok=True)
                shutil.move(str(png), str(keep_dir / f"{lid}.png"))
            for p in a["files"]:
                if p == png:
                    continue
                p.unlink(missing_ok=True)
            if a["remove_uploaded"]:
                uploaded.pop(lid, None)
                up_changed = True
            dropped[lid] = {"at": now_iso(), **scenes.get(lid, {})}
            dropped_changed = True
            print(f"✓ 下架 {lid}：不上线、不再重画（原图挪到 {DROP_KEEP_DIR}/）")
        else:
            passed[lid] = {"at": now_iso(), **scenes.get(lid, {})}
            passed_changed = True
            print(f"✓ 通过 {lid}：记进 {PASSED_FILE}")

    if up_changed:
        save_json(base / "uploaded.json", uploaded)
    if ver_changed:
        save_json(base / "r2-versions.json", versions)
    if reseed_changed:
        save_json(base / RESEED_FILE, reseed)
    if dropped_changed:
        save_json(base / DROPPED_FILE, dropped)
    if passed_changed:
        save_json(base / PASSED_FILE, passed)

    applied[file_sha] = {"at": now_iso(), "counts": {"redraw": len(redraw), "drop": len(drop), "pass": len(pas)}}
    save_json(base / APPLIED_FILE, applied)

    print(f"\n完成：重画 {len(redraw)} · 下架 {len(drop)} · 通过 {len(pas)}")
    print("下一轮出图循环会自动重画被标记的章（run-images.sh → build-jobs.mjs → gen-images-batch.py）")
    return 0


if __name__ == "__main__":
    sys.exit(main())
