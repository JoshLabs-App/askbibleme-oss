#!/bin/bash
# 独立的 webp 转换 + R2 上传循环（与出图并行跑）
#
# 2026-12-22 加：认让路闸门（PAUSE.images / PAUSE.hold）。
# 为什么必须认：发布前门禁要测体感速度，测帧耗时必须在闲机器上量才准。
# 出图侧（run-images.sh / run-all.sh）早就有闸门，但这个上传循环没有 ——
# 于是发布脚本落闸门让出图停下时，webp 转换（cwebp 吃 CPU）和 R2 上传
# 照跑不误，机器照样被压住，测速照样测出丢 vsync 的噪声值（16.67ms 的整数倍），
# 被误判成产品退化 → 发布被拦 → 下一轮继续被拦，插图永远发不出去。
# 闸门是结构性开关：文件在就停，删掉就恢复，不靠 kill 进程（launchd KeepAlive 会拉起来）。
# 口径跟 run-images.sh 同一套：闸门文件第一行 "#created <unix>" 带时间戳，
# 第二行 "#max_age N" 是超时分钟数（没写就按闸门类型取默认）。
# 没写 #created 的（有人手写 touch 出来的）→ 用文件 mtime 当起点，
# 否则这类闸门永远算不出年龄，也就永远不会自动解锁。
GATE_FILES=("$PWD/PAUSE.images" "$PWD/PAUSE.hold")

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
    if [ -z "$created" ]; then
      created=$(stat -f %m "$f" 2>/dev/null)
    fi
    if [ -n "$created" ]; then
      age=$(( ( $(date +%s) - created ) / 60 ))
      if [ "$age" -gt "$max" ]; then
        echo "[$(date '+%H:%M:%S')] 闸门 $f 已存在 $age 分钟（超过 ${max} 分钟），自动解锁（防闸门残留导致上传永久停摆）" >> upload-loop.log
        rm -f "$f"
        continue
      fi
    fi
    echo "[$(date '+%H:%M:%S')] 已暂停上传（$f：$(head -1 "$f" 2>/dev/null)）" >> upload-loop.log
    return 0
  done
  return 1
}

cd /Users/joshua/Desktop/APP/TEMP/AskBible-TEMP/batchall || exit 1
while true; do
  if pause_gate_active; then
    sleep 60
    continue
  fi
  node to-webp.mjs >> upload-loop.log 2>&1
  node upload-r2.mjs >> upload-loop.log 2>&1
  sleep 60
done
