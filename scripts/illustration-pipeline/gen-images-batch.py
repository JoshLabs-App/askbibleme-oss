#!/usr/bin/env python3
"""
批量出图进程：模型只加载一次，连续生成多张，省掉每次 CLI 重载模型的开销。

读 jobs.jsonl（每行 {"id": "...", "prompt": "...", "negative": "...", "seed": n, "out": "路径.png"}），
逐张生成并写 PNG。已存在的输出跳过（断点续跑）。

用 mflux 的 Python API（QwenImage21.generate_image）。

── 内存约束（2026-12-21 加）────────────────────────────────────────────
这个进程原先是「跑到全部出完才退出」的常驻进程，模型权重 + MLX 缓存常驻
10.7 GB 不释放（48 GB 机器实测压到 PhysMem 47 G/48 G，昨晚整机假死）。
现在改成 **一批一进程**：
  * --batch N（默认 20，也可环境变量 GEN_BATCH）：本批最多出 N 张就退出；
  * 退出前主动 del 模型 + mx.clear_cache()，让 MLX 立刻把内存还给系统；
  * 外层 run-images.sh 的 while 循环会重新拉起本脚本接下一批
    （模型加载实测只要 0.4 s，代价可忽略）。
"""
import argparse
import json
import os
import sys
import time
from pathlib import Path

SNAP = "/Users/joshua/Desktop/APP/00AIMODEL/huggingface-hub/models--mflux-community--qwen-image-2-1-turbo-mflux-q4/snapshots/84970354375db04f65d3cd23ee7890ca11956e37"
DIR = Path(__file__).resolve().parent

os.environ.setdefault("HF_HUB_OFFLINE", "1")

import mlx.core as mx

from mflux.models.common.compute_precision import ComputePrecision
from mflux.models.common.resolution.config_resolution import ConfigResolution
from mflux.models.qwen21.cli.qwen21_generate import FAMILY_MODELS, DEFAULT_MODEL
from mflux.models.qwen21.variants.txt2img.qwen_image_21 import QwenImage21
from mflux.models.qwen21.latent_creator.qwen21_latent_creator import Qwen21LatentCreator
from mflux.callbacks.callback_manager import CallbackManager
from mflux.utils.dimension_resolver import DimensionResolver
from mflux.utils.prompt_util import PromptUtil

# 限制 MLX 缓存：不限会分配巨大缓存导致 swap，1GB 是最快的（实测 48s → 33s/张）
mx.set_cache_limit(int(os.environ.get("MFLUX_CACHE_MB", "400")) * 1000 * 1000)


def avail_mb():
    import subprocess, re
    o = subprocess.run(["vm_stat"], capture_output=True, text=True).stdout
    g = lambda k: int(re.search(k + r":\s+(\d+)", o).group(1))
    return (g("Pages free") + g("Pages speculative") + g("Pages purgeable") + g("Pages inactive")) * 16384 / 1048576


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("limit", nargs="?", type=int, default=0, help="本批最多出图张数，0=不限")
    ap.add_argument("--batch", type=int, default=int(os.environ.get("GEN_BATCH", "20")),
                    help="本批出够多少张就退出并释放内存（默认 20）")
    args = ap.parse_args()
    limit = args.limit

    FAILED = set()
    ff = DIR / "FAILED.log"
    if ff.exists():
        FAILED = {l.split()[0] for l in ff.read_text(encoding="utf-8").splitlines() if l.strip()}
    jobs_file = Path(os.environ["GEN_JOBS_FILE"]) if os.environ.get("GEN_JOBS_FILE") else DIR / "jobs.jsonl"  # 单张重画通道用独立清单
    jobs = []
    with open(jobs_file, encoding="utf-8") as f:
        for line in f:
            line = line.strip()
            if line:
                jobs.append(json.loads(line))

    todo = []
    for j in jobs:
        out = DIR / j["out"]
        if out.exists() or j["id"] in FAILED:
            continue
        todo.append(j)
        if limit and len(todo) >= limit:
            break

    print(f"[{time.strftime('%H:%M:%S')}] 待生成 {len(todo)} 张（共 {len(jobs)}）", flush=True)
    if not todo:
        return

    print("[加载模型]", flush=True)
    t0 = time.time()
    model_config = ConfigResolution.resolve_restricted(
        None,
        DEFAULT_MODEL,
        model_path=SNAP,
        base_model="qwen-image-2.1-turbo",
        extra_keys=FAMILY_MODELS,
    )
    qwen = QwenImage21(
        quantize=4,
        model_path=SNAP,
        model_config=model_config,
        compute_precision=ComputePrecision.dtype_for("float16"),
        small_text_encoder=False,
    )
    print(f"[模型就绪] {time.time() - t0:.1f}s", flush=True)

    width, height = DimensionResolver.resolve(width=1280, height=720, reference_image_path=None)

    batch = args.batch if args.batch > 0 else len(todo)
    done_in_batch = 0

    # 暂停闸门：每张图之间检查一次（不是只在批外检查）。
    # 为什么放这里：发布门禁的体感测速会在本机跑无头 Chrome，出图进程抢 CPU 时
    # 测出来的帧耗时是 16.67ms 的整数倍（丢 vsync 噪声），会被误判成产品退化，
    # 结果是「出图在跑 → 发布永远发不出去」。原先只在 run-images.sh 的批次外检查，
    # 一批 20 张要跑 ~35 分钟才生效，闸门形同虚设。放到批内，每张之间查一次，
    # 十几秒内就能让路；出图有断点续跑（out 存在就跳过），暂停不丢进度。
    # 超时自动解锁：闸门可能因为发布脚本中途换版本而没被撤掉，
    # 残留的闸门会让出图永久停摆，所以超过 max_age 分钟就自动放行。
    # max_age 从闸门文件第二行的 "#max_age N" 读；没写就用类型默认值
    # （PAUSE.images=90 分钟发布测速用，PAUSE.hold=2880 分钟长期让路用）。
    # 不从环境变量读：环境变量随启动方式而变，实测 run-all.sh 那条就没继承到
    # 2880，48 小时让路被当成 90 分钟提前解锁。
    gate_files = [DIR / "PAUSE.images", DIR / "PAUSE.hold"]
    gate_default_max_age = {"PAUSE.images": 90, "PAUSE.hold": 2880}

    def pause_gate_active():
        for pause_file in gate_files:
            if not pause_file.exists():
                continue
            try:
                lines = pause_file.read_text(encoding="utf-8").splitlines()
            except OSError:
                continue
            max_age = gate_default_max_age.get(pause_file.name, 90)
            for line in lines[1:]:
                if line.startswith("#max_age "):
                    try:
                        max_age = int(line.split("#max_age ", 1)[1].split()[0])
                    except (ValueError, IndexError):
                        pass
                    break
            # 起点：优先用 #created 行；没有就退回文件 mtime。
            # 空文件或手写 touch 出来的闸门若没有起点，就算不出年龄，
            # 也就永远不会自动解锁 → 出图永久停摆。退回 mtime 保证它照样会过期。
            created = None
            if lines and lines[0].startswith("#created "):
                try:
                    created = int(lines[0].split("#created ", 1)[1].split()[0])
                except (ValueError, IndexError):
                    created = None
            if created is None:
                try:
                    created = int(pause_file.stat().st_mtime)
                except OSError:
                    created = None
            if created is not None:
                if time.time() - created > max_age * 60:
                    print(f"[闸门 {pause_file.name} 已存在超过 {max_age} 分钟，自动解锁（防闸门残留导致出图永久停摆）]", flush=True)
                    try:
                        pause_file.unlink()
                    except OSError:
                        pass
                    continue
            return True
        return False

    for i, j in enumerate(todo, 1):
        if pause_gate_active():
            print(f"[检测到暂停闸门，本批就地在第 {i}/{len(todo)} 张前停下，已出的 {done_in_batch} 张不丢]",
                  flush=True)
            break
        out = DIR / j["out"]
        out.parent.mkdir(parents=True, exist_ok=True)
        ok = False
        for attempt in range(1, 4):  # 最多 3 次，仍失败就跳过记日志
            try:
                image = qwen.generate_image(
                    seed=j["seed"] + (attempt - 1) * 7919,
                    prompt=j["prompt"],
                    negative_prompt=j.get("negative", ""),
                    width=width,
                    height=height,
                    guidance=1.0,
                    scheduler="linear",
                    image_path=None,
                    num_inference_steps=8,
                    image_strength=None,
                    step_cache_ratio=None,
                )
                image.save(path=str(out))
                if j.get("sceneHash"):
                    with open(str(out) + ".hash", "w", encoding="utf-8") as fh:
                        fh.write(j["sceneHash"])
                ok = True
                break
            except Exception as e:  # noqa: BLE001
                print(f"✗ {j['id']} 第{attempt}次: {type(e).__name__}: {str(e)[:200]}", flush=True)
        if ok:
            done_in_batch += 1
            el = time.time() - t0
            print(f"✓ {j['id']} ({i}/{len(todo)}, {el / 60:.1f} 分钟, {el / i:.1f}s/张)", flush=True)
        else:
            with open(DIR / "FAILED.log", "a", encoding="utf-8") as fh:
                fh.write(f"{j['id']} {time.strftime('%F %T')} 3次失败已跳过\n")

        # 批内内存守卫：可用内存(free+speculative+purgeable+inactive)<3500MB，做完当前张就退出本批
        if avail_mb() < 3500 and i < len(todo):
            print(f"[可用内存 {avail_mb():.0f}MB < 3500MB，本批提前退出释放内存]", flush=True)
            break

        # 出够一批就收工，把内存还给系统（外层循环会重新拉起接下一批）
        if done_in_batch >= batch and i < len(todo):
            print(f"[本批 {done_in_batch} 张完成，释放内存退出，剩余 {len(todo) - i} 张]", flush=True)
            break

    # 主动释放：模型权重 + MLX 缓存立刻归还系统，避免进程退出前还占着 10 GB
    try:
        del qwen
        mx.clear_cache()
    except Exception as e:  # noqa: BLE001
        print(f"[释放内存时出错，忽略] {e}", flush=True)

    if done_in_batch >= batch:
        print(f"[批次结束] 本批 {done_in_batch} 张", flush=True)
    else:
        print("[全部完成]", flush=True)


if __name__ == "__main__":
    main()
