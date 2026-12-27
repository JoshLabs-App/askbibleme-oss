#!/bin/bash
# 常驻批量出图：模型只加载一次，循环跑，每轮取新的 jobs
#
# ── JOSHUA 的人工反审标记怎么回流到这个流水线 ────────────────────────────
#
# 反审页（review/<BOOK>.html，线上的 https://media.askbible.me/read/review/）
# 在每张图上有三个复选框：通过 / 需重画 / 下架。勾选状态存在浏览器 localStorage
# （key = askbible-illust-review-v1），页面上「导出标记」按钮会复制出一个 JSON：
#
#     { "at": "...", "marked": { "PSA07": "redraw", ... },
#       "needAction": [ {id, book, chapter, verdict, title}, ... ] }
#
# 这个 JSON 要**手动喂回本目录**才会生效（这里不自动跑，因为标记要 JOSHUA 先导出）：
#
#   1) 在反审页点「导出标记」，把 JSON 存成文件（例如 ~/Downloads/review-marks.json）
#   2) 放进本目录的 review-marks/ 投放目录，或直接指定路径：
#        python3 apply-review-marks.py --marks review-marks/review-marks.json --confirm
#      （不给 --confirm 只打印计划，不动任何文件；--dry 同义）
#   3) 本脚本的下一轮循环会自动重画被标记的章：
#      - 需重画：图被删掉 → build-jobs.mjs 重新排进 jobs；
#        seed 会换一个（reseed.json 里累计 +100000 / +200000……），
#        保证不会又画出同一张坏图
#      - 下架：从 uploaded.json 移除 → 不再进线上数据，也不再重画（dropped.json）
#      - 通过：记进 review-passed.json
#
# 另有 watch-review-marks.sh（每 10 分钟扫 review-marks/，有 JSON 就自动应用），
# 由 run-review-marks-loop.sh 常驻跑着。手动跑 apply-review-marks.py 效果一样。
#
# ─────────────────────────────────────────────────────────────────────────
cd /Users/joshua/Desktop/APP/TEMP/AskBible-TEMP/batchall
export HF_HUB_OFFLINE=1
export MFLUX_CACHE_MB=400
# 一批一进程：每批出 20 张就退出释放内存（模型加载 0.4s，代价可忽略）
export GEN_BATCH=20
PY=~/.local/share/uv/tools/mflux/bin/python

# 内存水位检查：可用内存低于 6 GB 时不出图，等一等再试。
# 昨晚整机假死就是内存被出图进程吃光后没有退路（2026-12-21 事故复盘）。
# 可用内存 = free + speculative + purgeable + inactive（inactive 可回收），
# 用 vm_stat 而不是 memory_pressure：后者要 60%+ CPU，循环里太重。
wait_for_memory() {
  local avail_gb
  while true; do
    avail_gb=$(vm_stat | awk '
      /Pages free/ {f=$3} /Pages speculative/ {s=$3} /Pages purgeable/ {p=$3} /Pages inactive/ {i=$3}
      END {gsub("\\.","",f);gsub("\\.","",s);gsub("\\.","",p);gsub("\\.","",i);
           printf "%.2f", (f+s+p+i)*16384/1024/1024/1024}')
    if awk "BEGIN{exit !($avail_gb < 6)}"; then
      echo "[$(date '+%H:%M:%S')] 可用内存仅 ${avail_gb} GB，等 5 分钟再出图" >> run-images.log
      sleep 300
    else
      return 0
    fi
  done
}

# ── 暂停闸门 ────────────────────────────────────────────────────────────
# 2026-12-21 加：出图会一直占 CPU/GPU，把机器 load 顶上去，发布门禁的测速就会
# 测出丢 vsync 的噪声值（16.67ms 整数倍）而被误判为产品退化 —— 结果是出图在跑，
# 发布就永远发不出去。launchd 是 KeepAlive 的，只 kill 进程会被立刻拉起来，
# 所以必须用标记文件当结构性闸门：文件在就不出图，删掉就恢复。
# 出图有断点续跑（jobs.jsonl 里 out 存在的跳过），暂停不丢进度。
GATE_FILES=("$PWD/PAUSE.images" "$PWD/PAUSE.hold")

# 闸门超时自动解锁：闸门文件里写的是「暂停原因」，第一行以 "#created " 开头带时间戳。
# 超过 max_age 分钟就当作失效、自动解锁（max_age 取文件第二行的 "#max_age N"，
# 没写就用该闸门的类型默认值，见 gate_default_max_age）。
# 超时值写在**闸门文件自己身上**，不靠环境变量继承：环境变量会随启动方式而变。
# 本机实测 `ps eww` 读不出进程环境，run-all.sh 那条就没继承到 2880，
# 于是 48 小时的让路被当成默认 90 分钟，提前解锁。写进文件，谁读都是同一个值。
# 为什么必须有这个兜底：写闸门的是发布脚本，而发布脚本会「用发布提交里的那一版
# 重新执行自己」—— 那一版可能没有撤闸门的代码。闸门一旦残留，出图就永远停着，
# 整条插图流水线死掉且没有任何报错。超时解锁保证「最坏情况只是多等一会儿」，
# 不会变成永久停摆。
#
# 两个闸门文件**互不覆盖**，各自管各自的用途（2026-12-21 修）：
#   PAUSE.images —— 发布测速让路。发布脚本（01AskBible/scripts/deploy-direct.sh）落、
#                     测完删，默认 90 分钟自动解锁（防残留停摆）。
#   PAUSE.hold   —— 长期让路。人工落（如给高路讲道转录让路 48 小时），
#                     默认 2880 分钟（48 小时）自动解锁。
# 为什么必须分开：原先只有一个 PAUSE.images，发布脚本一落闸门就把人工让路的
# 闸门顶掉了，测完再把它删掉 —— 48 小时的让路当场失效，出图抢回 CPU。
gate_default_max_age() {
  case "$1" in
    *PAUSE.hold) echo 2880 ;;   # 长期让路：48 小时
    *) echo 90 ;;               # 发布测速让路：一轮测速 ~25 分钟，90 分钟足够宽松
  esac
}

pause_gate_active() {
  local f created age max
  for f in "${GATE_FILES[@]}"; do
    [ -f "$f" ] || continue
    created=$(head -1 "$f" 2>/dev/null | sed -n 's/^#created \([0-9]*\)$/\1/p')
    max=$(sed -n 's/^#max_age \([0-9]*\)$/\1/p' "$f" 2>/dev/null | head -1)
    [ -n "$max" ] || max=$(gate_default_max_age "$f")
    # 闸门文件没有 #created 行（有人手写 touch 出来的）→ 用文件 mtime 当起点。
    # 否则这类闸门永远算不出年龄，也就永远不会自动解锁，出图会永久停摆。
    if [ -z "$created" ]; then
      created=$(stat -f %m "$f" 2>/dev/null)
    fi
    if [ -n "$created" ]; then
      age=$(( ( $(date +%s) - created ) / 60 ))
      if [ "$age" -gt "$max" ]; then
        echo "[$(date '+%H:%M:%S')] 闸门 $f 已存在 $age 分钟（超过 ${max} 分钟），自动解锁（防闸门残留导致出图永久停摆）" >> run-images.log
        rm -f "$f"
        continue
      fi
    fi
    echo "[$(date '+%H:%M:%S')] 已暂停出图（$f：$(head -1 "$f" 2>/dev/null)）" >> run-images.log
    return 0
  done
  return 1
}

while true; do
  # ── 暂停闸门（必须在 while 循环内检查）──────────────────────────────
  # 2026-12-21 修：这个检查原先写在 while 循环**外面**，`continue` 在循环外只是
  # 报错然后继续往下走（bash 行为：`continue: only meaningful in a for/while loop`），
  # 所以闸门形同虚设 —— 闸门文件在，出图照样跑。挪进循环最顶上才真的拦得住。
  # 批内还有一道更快的闸门（gen-images-batch.py 每张图之间查一次），十几秒内让路。
  if pause_gate_active; then
    sleep 60
    continue
  fi

  # 出图前先查「图与现在这版文案是否一致」，不一致的重画（文案被改过就会自动修）
  python3 check-stale.py --delete >> run-images.log 2>&1
  # 图片质量门禁：废图（纯色/空白/块状崩坏/文件损坏/尺寸不对）删掉重画；
  # 同一张重画 2 次仍是废图就隔离，不进线上数据
  python3 detect-bad-images.py --delete >> run-images.log 2>&1
  # 有新文案就重新生成 jobs
  node build-jobs.mjs >> run-images.log 2>&1
  remaining=$(python3 -c "
import json,os
jobs=[json.loads(l) for l in open('jobs.jsonl') if l.strip()]
print(sum(1 for j in jobs if not os.path.exists(j['out'])))
")
  echo "[$(date '+%H:%M:%S')] 待生成 $remaining 张" >> run-images.log
  # 全部出完时不退出（launchd 会 KeepAlive 重启，退出就成死循环），
  # 改成休眠待命：等人工标记回流或新文案来了自动接上
  if [ "$remaining" = "0" ]; then
    echo "[$(date '+%H:%M:%S')] 全部完成，待命中（10 分钟后再查）" >> run-images.log
    sleep 600
    continue
  fi
  wait_for_memory
  # 出图脚本跑一批（20 张）就自己退出并释放内存，外层循环接下一批
  $PY gen-images-batch.py >> run-images.log 2>&1
  # 每批结束把新出的 PNG 转成 webp + 缩略图（转之前先过图片质量门禁）
  node to-webp.mjs >> run-images.log 2>&1
done
