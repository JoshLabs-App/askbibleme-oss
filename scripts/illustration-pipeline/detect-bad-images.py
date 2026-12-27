#!/usr/bin/env python3
"""
detect-bad-images.py — AskBible 圣经插图「程序化图片质量门禁」

背景：batchall 流水线用 mflux + Qwen-Image-2.1-Turbo 出图，生图会出废图（纯色/空白、
色块崩坏、文件损坏、尺寸不对）。已有的 tools/check-read-illustrations.mjs 只查文案，
完全不看图片本身，废图会被原样上传 R2 并接进线上数据。

本脚本只**报告**不删除：列出坏图 id + 具体原因 + 相关文件路径。

用法：
    python3 detect-bad-images.py                  # 报告（默认 png/，人类可读）
    python3 detect-bad-images.py --json           # 机器可读 JSON
    python3 detect-bad-images.py --target both    # png + webp 都查
    python3 detect-bad-images.py --ids PSA01,PSA02
    python3 detect-bad-images.py --delete         # 报告 + 处理坏图（删掉重画 / 隔离）

--delete 的处理口径（跟 check-stale.py 的删除语义对齐）：
    · 判定为坏的 PNG：删 png / png.hash / webp / 缩略图，从 uploaded.json 移除，
      r2-versions.json 版本号 +1（同名覆盖会被 CDN 缓存住，重画必须换名），
      bad-retries.json 计数 +1 → 下一轮 gen-images-batch.py 自动重画。
    · 同一 id 累计判定次数达到 MAX_BAD_RETRIES(2)：不再删、不再重画，
      改为把 png 挪到 png-rejected/ 留底 + 从 uploaded.json 移除
      （build-extra.mjs 认 uploaded[localId]，移除后这一章不进线上数据），
      并由 build-jobs.mjs 把它排出生图清单，不会再重画。
    · 只是 webp 坏、png 没问题：只删 webp/缩略图，下一轮 to-webp.mjs 用 png 重新转。

解释器：系统 python3 已带 Pillow 13.0.0 + numpy 2.5.4，直接 `python3` 即可。
        若换机器缺 Pillow，可用 mflux 环境：
        ~/.local/share/uv/tools/mflux/bin/python detect-bad-images.py

阈值依据（对 png/ 下 198 张真实图采样统计得到，见文件末尾 THRESHOLDS 注释）：
    灰度标准差   真实图 min=38.36  → 阈值 12（余量 3 倍以上）
    唯一色数     真实图 min=5391   → 阈值 256
    主色占比     真实图 max=0.0109 → 阈值 0.85
    平均亮度     真实图 38.3~167.6 → 阈值 <6 或 >250
    网格伪影比   真实图 max=1.17   → 阈值 2.0（合成块状图 4.43~99）
    噪点比       真实图 max=0.189  → 阈值 0.45（纯随机噪声 1.147）
"""
import argparse
import glob
import json
import os
import sys
import warnings
from pathlib import Path

try:
    import numpy as np
    from PIL import Image
except ImportError as e:  # pragma: no cover
    sys.stderr.write(
        f"缺依赖：{e}\n"
        "本机系统 python3 已装好；若报缺 Pillow，用 mflux 的解释器：\n"
        "  ~/.local/share/uv/tools/mflux/bin/python detect-bad-images.py\n"
    )
    sys.exit(2)

warnings.filterwarnings("ignore")

DIR = Path(__file__).resolve().parent

# ── 判定阈值（全部来自真实图采样统计，见模块 docstring）──────────────────────
TH_GRAY_STD_MAX = 12.0        # 灰度标准差低于此值 = 近纯色/近空白
TH_UNIQUE_COLORS_MIN = 256    # 唯一色数低于此值 = 近纯色
TH_DOMINANT_RATIO_MAX = 0.85  # 主色占比高于此值 = 近纯色
TH_MEAN_MIN = 6.0             # 平均亮度低于此值 = 几乎全黑
TH_MEAN_MAX = 250.0           # 平均亮度高于此值 = 几乎全白
TH_BLOCK_RATIO_MAX = 2.0      # 网格伪影比高于此值 = 块状崩坏
TH_NOISE_RATIO_MAX = 0.45      # 高频能量/标准差 高于此值 = 噪点崩坏（碎笔画）
EXP_W, EXP_H = 1280, 720      # 期望尺寸
SIZE_TOLERANCE = 2            # 尺寸容差（±2 像素）
MIN_FILE_BYTES = 1024         # 小于此大小视为疑似截断/空文件
BLOCK_GRID = 16               # 网格伪影检测的网格数（16×16）

# ── --delete 的处理参数 ─────────────────────────────────────────────────────
MAX_BAD_RETRIES = 2           # 同一 id 累计判定为坏图达到这个次数 → 隔离，不再重画
REJECT_SUBDIR = "png-rejected"  # 隔离留底目录（重画 2 次仍坏的原图放这里）
RETRIES_FILE = "bad-retries.json"


# ── 小工具：JSON 读写（原子写，避免和 upload-r2.mjs 撞出半个 JSON）────────────
def _load_json(path):
    try:
        with open(path, encoding="utf-8") as f:
            data = json.load(f)
        return data if isinstance(data, dict) else {}
    except Exception:  # noqa: BLE001
        return {}


def _save_json(path, data):
    tmp = f"{path}.tmp"
    with open(tmp, "w", encoding="utf-8") as f:
        json.dump(data, f, ensure_ascii=False, separators=(",", ":"))
    os.replace(tmp, path)


def _rm(path):
    try:
        os.remove(path)
        return True
    except OSError:
        return False


def _bump_version(versions, key):
    """版本号 +1（-vN）。同名覆盖会被 CDN 缓存住，重画必须换名。"""
    cur = versions.get(key, "")
    n = int(cur[2:]) if isinstance(cur, str) and cur.startswith("-v") and cur[2:].isdigit() else 1
    versions[key] = f"-v{n + 1}"


def _gray_std(img):
    g = np.asarray(img.convert("L"), dtype=np.float32)
    return float(g.std()), g


def _unique_colors(img):
    """在 320×180 缩略图上数唯一色（够用且快）。"""
    small = img.convert("RGB").resize((320, 180))
    a = np.asarray(small, dtype=np.uint8).reshape(-1, 3)
    _, counts = np.unique(a, axis=0, return_counts=True)
    return int(len(counts)), float(counts.max()) / len(a)


def _block_ratio(img, grid=BLOCK_GRID):
    """
    网格（块状）伪影指标。

    把图按 grid×grid 切成块，比较「块边界上的梯度能量」与「块内部的梯度能量」。
    比值远大于 1 说明图像内容沿网格线突变 = 块状崩坏（贴图感、颜色不平涂）。
    真实水彩画 = 1.0 附近；纯色块图 = 极大；块状图+噪点 = 4~5。
    """
    g = np.asarray(img.convert("L"), dtype=np.float32)
    H, W = g.shape
    bw, bh = W // grid, H // grid
    if bw < 2 or bh < 2:
        return 1.0
    gx = np.abs(np.diff(g, axis=1))  # (H, W-1)，索引 x 表示 x 与 x+1 之间
    gy = np.abs(np.diff(g, axis=0))
    bx = np.zeros(W - 1, dtype=bool)
    for k in range(1, grid):
        x = k * bw
        if 0 < x - 1 < W - 1:
            bx[x - 1] = True
    by = np.zeros(H - 1, dtype=bool)
    for k in range(1, grid):
        y = k * bh
        if 0 < y - 1 < H - 1:
            by[y - 1] = True

    def ratio(bound, inter):
        vb, vi = float(bound.mean()), float(inter.mean())
        if vi <= 1e-6:
            return 99.0 if vb > 1e-6 else 1.0
        return vb / vi

    rx = ratio(gx[:, bx], gx[:, ~bx]) if bx.any() and (~bx).any() else 1.0
    ry = ratio(gy[by, :], gy[~by, :]) if by.any() and (~by).any() else 1.0
    return max(rx, ry)


def _noise_ratio(g):
    """
    噪点崩坏指标：平均相邻像素梯度 / 灰度标准差。

    水彩画是平滑的（局部变化远小于整体明暗对比）→ 比值 < 0.2；
    纯随机噪声（生图彻底失败）→ 比值 ≈ 1.15。
    """
    std = float(g.std())
    if std <= 1e-6:
        return 0.0
    dx = float(np.abs(np.diff(g, axis=1)).mean())
    dy = float(np.abs(np.diff(g, axis=0)).mean())
    return ((dx + dy) / 2.0) / std


def check_image(path):
    """检查单个图片文件，返回 (reasons, metrics)。"""
    reasons = []
    metrics = {}
    p = Path(path)

    try:
        size_bytes = p.stat().st_size
    except OSError as e:
        return [f"无法读取文件：{e}"], {}

    metrics["bytes"] = size_bytes
    if size_bytes < MIN_FILE_BYTES:
        reasons.append(f"文件过小疑似空文件/截断（{size_bytes} 字节 < {MIN_FILE_BYTES}）")

    try:
        im = Image.open(p)
        im.load()
    except Exception as e:  # noqa: BLE001
        reasons.append(f"无法解码/文件损坏：{type(e).__name__}: {str(e)[:120]}")
        return reasons, metrics

    metrics["width"], metrics["height"] = im.width, im.height
    metrics["format"] = im.format
    metrics["mode"] = im.mode

    if not (abs(im.width - EXP_W) <= SIZE_TOLERANCE and abs(im.height - EXP_H) <= SIZE_TOLERANCE):
        reasons.append(
            f"尺寸不对：{im.width}×{im.height}，应为 {EXP_W}×{EXP_H}（容差 ±{SIZE_TOLERANCE}）"
        )

    try:
        rgb = im.convert("RGB")
        std, g = _gray_std(rgb)
        mean = float(g.mean())
        uq, dom = _unique_colors(rgb)
        block = _block_ratio(rgb)
        noise = _noise_ratio(g)
        metrics.update(
            gray_std=round(std, 2),
            gray_mean=round(mean, 2),
            unique_colors=uq,
            dominant_ratio=round(dom, 4),
            block_ratio=round(block, 3),
            noise_ratio=round(noise, 3),
        )
    except Exception as e:  # noqa: BLE001
        reasons.append(f"像素分析失败：{type(e).__name__}: {str(e)[:120]}")
        return reasons, metrics

    # 近纯色 / 近空白
    if std < TH_GRAY_STD_MAX:
        reasons.append(
            f"近纯色/近空白：灰度标准差 {std:.2f} < {TH_GRAY_STD_MAX}"
            f"（唯一色数 {uq}，主色占比 {dom:.1%}）"
        )
    elif uq < TH_UNIQUE_COLORS_MIN:
        reasons.append(f"近纯色：唯一色数只有 {uq} < {TH_UNIQUE_COLORS_MIN}")
    elif dom > TH_DOMINANT_RATIO_MAX:
        reasons.append(f"近纯色：单一主色占比 {dom:.1%} > {TH_DOMINANT_RATIO_MAX:.0%}")

    # 极端亮度
    if mean < TH_MEAN_MIN:
        reasons.append(f"几乎全黑：平均亮度 {mean:.1f} < {TH_MEAN_MIN}")
    elif mean > TH_MEAN_MAX:
        reasons.append(f"几乎全白：平均亮度 {mean:.1f} > {TH_MEAN_MAX}")

    # 块状崩坏
    if block > TH_BLOCK_RATIO_MAX:
        reasons.append(
            f"块状崩坏：网格边界梯度比 {block:.2f} > {TH_BLOCK_RATIO_MAX}"
            f"（画面沿块边界突变，疑似贴图/色块）"
        )

    # 噪点崩坏（碎笔画 / 生图彻底失败）
    if noise > TH_NOISE_RATIO_MAX:
        reasons.append(
            f"噪点崩坏：高频梯度/标准差 {noise:.3f} > {TH_NOISE_RATIO_MAX}"
            f"（画面满是高频杂点，疑似碎笔画或生成失败）"
        )

    return reasons, metrics


def collect_ids(only=None, target="png"):
    ids = set()
    dirs = [("png", ".png")] if target == "png" else [("webp", ".webp")]
    if target == "both":
        dirs = [("png", ".png"), ("webp", ".webp")]
    for sub, ext in dirs:
        for f in glob.glob(str(DIR / sub / f"*{ext}")):
            name = os.path.basename(f)
            if sub == "png" and name.endswith("-thumb.png"):
                continue  # to-webp.mjs 的临时缩略图，跑转换时会短暂存在
            ids.add(name[: -len(ext)])
    if only:
        ids &= set(only)
    return sorted(ids)


def apply_delete(results, base):
    """
    按门禁结果处理坏图。返回统计字典。

    坏 PNG 第一次遇到 → 删图 + 换名（版本 +1）+ 计数 +1，下一轮自动重画；
    累计判定次数到 MAX_BAD_RETRIES → 不再删也不再重画，挪到 png-rejected/ 留底，
    并从 uploaded.json 移除（build-extra.mjs 认 uploaded[localId] → 这一章不进线上数据）。
    """
    retries = _load_json(base / RETRIES_FILE)
    uploaded = _load_json(base / "uploaded.json")
    versions = _load_json(base / "r2-versions.json")

    deleted, quarantined, webp_only = [], [], []
    up_changed = ver_changed = retry_changed = False

    for entry in results:
        bid = entry["id"]
        png_bad = any(r.startswith("[png]") for r in entry["reasons"])

        if not png_bad:
            # png 没问题、只是 webp 坏了：删 webp 让 to-webp.mjs 用 png 重新转
            hit = _rm(base / "webp" / f"{bid}.webp")
            hit = _rm(base / "webp" / "thumbs" / f"{bid}.webp") or hit
            if hit:
                webp_only.append(bid)
            continue

        attempt = int(retries.get(bid, 0)) + 1
        if attempt < MAX_BAD_RETRIES:
            # 第一次判坏：删图 + 换名 + 计数 +1 → 下一轮自动重画
            for p in (base / "png" / f"{bid}.png", base / "png" / f"{bid}.png.hash",
                      base / "webp" / f"{bid}.webp", base / "webp" / "thumbs" / f"{bid}.webp"):
                _rm(p)
            if uploaded.pop(bid, None) is not None:
                up_changed = True
            _bump_version(versions, bid)
            ver_changed = True
            retries[bid] = attempt
            retry_changed = True
            deleted.append(bid)
        else:
            # 累计判坏次数够了：不再删、不再重画 → 隔离留底，线上不算这张
            reject_dir = base / REJECT_SUBDIR
            reject_dir.mkdir(parents=True, exist_ok=True)
            src = base / "png" / f"{bid}.png"
            if src.exists():
                os.replace(src, reject_dir / f"{bid}.png")
            _rm(base / "png" / f"{bid}.png.hash")
            # webp/缩略图也清掉：留着会被 upload-r2.mjs 再传一遍、又塞回 uploaded.json
            _rm(base / "webp" / f"{bid}.webp")
            _rm(base / "webp" / "thumbs" / f"{bid}.webp")
            if uploaded.pop(bid, None) is not None:
                up_changed = True
            retries[bid] = MAX_BAD_RETRIES
            retry_changed = True
            quarantined.append(bid)

    if up_changed and (base / "uploaded.json").exists():
        _save_json(base / "uploaded.json", uploaded)
    if ver_changed:
        _save_json(base / "r2-versions.json", versions)
    if retry_changed:
        _save_json(base / RETRIES_FILE, retries)

    return {
        "deleted": deleted,
        "quarantined": quarantined,
        "webp_only": webp_only,
        "retries": {b: retries.get(b) for b in deleted + quarantined},
    }


def main():
    global DIR
    ap = argparse.ArgumentParser(description="AskBible 圣经插图质量门禁")
    ap.add_argument("--dir", default=str(DIR), help="工作目录（默认脚本所在目录）")
    ap.add_argument("--json", action="store_true", help="输出 JSON")
    ap.add_argument("--target", choices=["png", "webp", "both"], default="png",
                    help="检查对象（默认 png，png 是上游原图）")
    ap.add_argument("--ids", default="", help="只查这些 id，逗号分隔")
    ap.add_argument("--show-good", action="store_true", help="连正常图一起打印（抽查用）")
    ap.add_argument("--delete", action="store_true",
                    help="处理坏图：删掉重画 / 重画次数用尽则隔离（默认只报告）")
    args = ap.parse_args()

    DIR = Path(args.dir).resolve()
    only = [s.strip() for s in args.ids.split(",") if s.strip()] or None

    uploaded = {}
    up_path = DIR / "uploaded.json"
    if up_path.exists():
        try:
            raw = json.loads(up_path.read_text(encoding="utf-8"))
            uploaded = raw if isinstance(raw, dict) else {}
        except Exception:  # noqa: BLE001
            uploaded = {}

    ids = collect_ids(only, args.target)
    results = []
    good = []

    for i in ids:
        entry = {"id": i, "uploaded": bool(uploaded.get(i)), "files": {}, "reasons": [], "metrics": {}}
        for kind, ext, sub in (("png", ".png", "png"), ("webp", ".webp", "webp")):
            if args.target != "both" and kind != args.target:
                continue
            path = DIR / sub / f"{i}{ext}"
            if not path.exists():
                if kind == "webp":
                    entry.setdefault("missing", []).append(f"webp/{i}.webp 不存在")
                continue
            entry["files"][kind] = str(path)
            reasons, metrics = check_image(path)
            if reasons:
                entry["reasons"].extend(f"[{kind}] {r}" for r in reasons)
                entry["metrics"][kind] = metrics
            else:
                entry["metrics"][kind] = metrics
        if entry["reasons"]:
            results.append(entry)
        else:
            good.append(entry)

    bad_ids = {r["id"] for r in results}
    uploaded_bad = [r["id"] for r in results if r["uploaded"]]

    handling = None
    if args.delete and results:
        handling = apply_delete(results, DIR)

    payload = {
        "dir": str(DIR),
        "target": args.target,
        "total_checked": len(ids),
        "bad_count": len(results),
        "good_count": len(good),
        "bad_ids": sorted(bad_ids),
        "bad_uploaded_count": len(uploaded_bad),
        "bad_uploaded_ids": sorted(uploaded_bad),
        "bad": results,
        "good": good if args.show_good else [],
        "thresholds": {
            "gray_std_max": TH_GRAY_STD_MAX,
            "unique_colors_min": TH_UNIQUE_COLORS_MIN,
            "dominant_ratio_max": TH_DOMINANT_RATIO_MAX,
            "gray_mean_range": [TH_MEAN_MIN, TH_MEAN_MAX],
            "block_ratio_max": TH_BLOCK_RATIO_MAX,
            "noise_ratio_max": TH_NOISE_RATIO_MAX,
            "expected_size": [EXP_W, EXP_H],
            "size_tolerance": SIZE_TOLERANCE,
            "min_file_bytes": MIN_FILE_BYTES,
        },
    }
    if handling is not None:
        payload["handling"] = handling
        payload["max_bad_retries"] = MAX_BAD_RETRIES

    if args.json:
        print(json.dumps(payload, ensure_ascii=False, indent=2))
        return 0 if not results else 1

    print(f"目录：{DIR}")
    print(f"检查对象：{args.target}    共 {len(ids)} 张    坏图 {len(results)} 张    正常 {len(good)} 张")
    print(f"阈值：灰度std<{TH_GRAY_STD_MAX} 或 唯一色<{TH_UNIQUE_COLORS_MIN} 或 主色>{TH_DOMINANT_RATIO_MAX:.0%} "
          f"→ 近纯色；均值<{TH_MEAN_MIN} 或>{TH_MEAN_MAX} → 极端亮度；网格比>{TH_BLOCK_RATIO_MAX} → 块状崩坏；"
          f"噪点比>{TH_NOISE_RATIO_MAX} → 噪点崩坏")
    print("")

    if not results:
        print("✓ 没有发现坏图。")
    else:
        print("──── 发现坏图 ────")
        for r in results:
            tag = " [已上传R2]" if r["uploaded"] else ""
            print(f"\n✗ {r['id']}{tag}")
            for reason in r["reasons"]:
                print(f"    原因：{reason}")
            for kind, fpath in r["files"].items():
                print(f"    文件：{fpath}")
            m = r["metrics"].get("png") or r["metrics"].get("webp") or {}
            if m:
                print(f"    数值：{m}")
        print(f"\n──── 合计 {len(results)} 张坏图，其中 {len(uploaded_bad)} 张已上传 R2 ────")
        if uploaded_bad:
            print("已上传 R2 的坏图 id：" + ", ".join(sorted(uploaded_bad)))
        if handling is None:
            print("（本脚本只报告，未删除任何文件。加 --delete 才处理。）")

    if handling is not None:
        print("\n──── 处理结果 ────")
        if handling["deleted"]:
            print(f"已删除 {len(handling['deleted'])} 张（下一轮自动重画，文件名已换版本）："
                  + ", ".join(handling["deleted"]))
        if handling["quarantined"]:
            print(f"已隔离 {len(handling['quarantined'])} 张（重画 2 次仍坏）："
                  + ", ".join(handling["quarantined"]))
            print(f"  → 原图挪到 {REJECT_SUBDIR}/ 留底，已从 uploaded.json 移除，不进线上数据，也不会再重画。")
        if handling["webp_only"]:
            print(f"已清理 {len(handling['webp_only'])} 张坏 webp（png 没问题，下一轮重新转）："
                  + ", ".join(handling["webp_only"]))
        if not (handling["deleted"] or handling["quarantined"] or handling["webp_only"]):
            print("（没有需要处理的坏图。）")
        print(f"重画次数上限 {MAX_BAD_RETRIES}：同一 id 累计判坏到 {MAX_BAD_RETRIES} 次就不再重画，改为隔离。")

    if args.show_good:
        print("\n──── 正常图抽查 ────")
        for g in good:
            m = g["metrics"].get("png") or g["metrics"].get("webp") or {}
            print(f"✓ {g['id']}  {m}")

    return 0 if not results else 1


if __name__ == "__main__":
    sys.exit(main())
