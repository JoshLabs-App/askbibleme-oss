#!/bin/bash
# 检查「标记投放目录」review-marks/ 里有没有 JOSHUA 导出的新标记 JSON，
# 有就自动回流到流水线（等价于 apply-review-marks.py --marks <文件> --confirm），
# 应用成功后把该 JSON 移到 review-marks/applied/ 存档。
#
# 单次执行（跑一次就退出）；常驻循环由 run-review-marks-loop.sh 调它。
#
# 投放办法（任选）：
#   A) JOSHUA 导出标记后，把 JSON 存到  review-marks/ 目录里 → 下一轮自动生效
#   B) 手动立刻生效：
#        python3 apply-review-marks.py --marks <路径> --confirm
#
# 安全：脚本本身不加 --confirm 之外的任何破坏性操作；应用前 apply-review-marks.py
# 会先打印完整计划；应用失败（退出码非 0）就不移动文件，下一轮重试。
cd /Users/joshua/Desktop/APP/TEMP/AskBible-TEMP/batchall || exit 1

IN_DIR="review-marks"
APPLIED_DIR="$IN_DIR/applied"
LOG="review-marks.log"
mkdir -p "$IN_DIR" "$APPLIED_DIR"

# 先取回读者的插图纠错（自己限流 30 分钟一次）：初审、把 JOSHUA 定了的写成标记文件（D-547）。
# 取不到不影响下面处理已有标记。launchd 的 PATH 里没有 homebrew，要补上。
export PATH="/opt/homebrew/bin:/usr/local/bin:$PATH"
node illust-corrections.mjs >> "$LOG" 2>&1 || echo "[$(date '+%Y-%m-%d %H:%M:%S')] 取插图纠错失败，下一轮再试" >> "$LOG"

# 只处理 .json（跳过 .tmp 半成品和 applied/ 存档）
shopt -s nullglob
files=("$IN_DIR"/*.json)
shopt -u nullglob

if [ ${#files[@]} -eq 0 ]; then
  exit 0
fi

for f in "${files[@]}"; do
  [ -f "$f" ] || continue
  base=$(basename "$f")
  echo "[$(date '+%Y-%m-%d %H:%M:%S')] 发现标记文件 $f - 开始应用" >> "$LOG"
  if python3 apply-review-marks.py --marks "$f" --confirm >> "$LOG" 2>&1; then
    ts=$(date '+%Y%m%d-%H%M%S')
    mv -f "$f" "$APPLIED_DIR/${ts}_${base}"
    echo "[$(date '+%Y-%m-%d %H:%M:%S')] 已应用并归档到 $APPLIED_DIR/${ts}_${base}" >> "$LOG"
  else
    echo "[$(date '+%Y-%m-%d %H:%M:%S')] 应用失败 - 保留原文件等下一轮重试：$f" >> "$LOG"
  fi
done
exit 0
