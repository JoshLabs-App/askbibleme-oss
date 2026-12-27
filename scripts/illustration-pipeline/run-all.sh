#!/bin/bash
# 纯脚本整批出图：出图(mflux) → webp → R2 → 审阅页。零模型调用、不反审、不发版。
# 用法：./run-all.sh [最多出几张，默认全部]
#
# 暂停：出图闸门文件在就停（跟 run-images.sh 认同一套，见下面的 GATE_FILES）。
# 不要再单独用 touch PAUSE —— 那个文件名少了 .images 后缀，跟真正的闸门不是同一个，
# 结果闸门在它照样跑（2026-12-21 实测：它每 3 秒空转一轮，抢 CPU 但一张图没出）。
#
# 这条线跟 launchd 管的 run-images.sh 职责重叠（都出图、都转 webp 都传 R2）。
# 平时交给 launchd 那条，不要手工起这条 —— 两条同时跑会互相抢 GPU，且闸门容易漏。
cd /Users/joshua/Desktop/APP/TEMP/AskBible-TEMP/batchall
export FAST_UPLOAD=1 HF_HUB_OFFLINE=1 MFLUX_CACHE_MB=400
PY=~/.local/share/uv/tools/mflux/bin/python
MAX=${1:-0}; BATCH=${GEN_BATCH:-20}
LOG=run-all.log
# 与 run-images.sh 完全同一套闸门：PAUSE.images（发布测速让路）/ PAUSE.hold（长期让路）。
# 超时取文件第二行的 "#max_age N"，没写用类型默认值。
GATE_FILES=("$PWD/PAUSE.images" "$PWD/PAUSE.hold")
gate_default_max_age() {
  case "$1" in
    *PAUSE.hold) echo 2880 ;;
    *) echo 90 ;;
  esac
}
gate_active() {
  local f created age max
  for f in "${GATE_FILES[@]}"; do
    [ -f "$f" ] || continue
    created=$(head -1 "$f" 2>/dev/null | sed -n 's/^#created \([0-9]*\)$/\1/p')
    max=$(sed -n 's/^#max_age \([0-9]*\)$/\1/p' "$f" 2>/dev/null | head -1)
    [ -n "$max" ] || max=$(gate_default_max_age "$f")
    # 没有 #created 行（手写 touch 出来的闸门）→ 用文件 mtime 当起点，
    # 否则它永远算不出年龄、永远不会自动解锁，出图会永久停摆。
    [ -n "$created" ] || created=$(stat -f %m "$f" 2>/dev/null)
    if [ -n "$created" ]; then
      age=$(( ( $(date +%s) - created ) / 60 ))
      if [ "$age" -gt "$max" ]; then
        echo "[$(date +%T)] 闸门 $f 已存在 $age 分钟（超过 ${max} 分钟），自动解锁" >> $LOG
        rm -f "$f"
        continue
      fi
    fi
    return 0
  done
  return 1
}
total=$(python3 -c "import json;print(sum(1 for l in open('jobs.jsonl') if l.strip()))")
start_have=$(ls png/*.png 2>/dev/null | wc -l)
t0=$(date +%s)
avail() { vm_stat | awk '/Pages free/{f=$3}/Pages speculative/{s=$3}/Pages purgeable/{p=$3}/Pages inactive/{i=$3}END{gsub("\\.","",f);gsub("\\.","",s);gsub("\\.","",p);gsub("\\.","",i);printf "%.2f",(f+s+p+i)*16384/1073741824}'; }
progress() {
  have=$(ls png/*.png 2>/dev/null | wc -l); up=$(python3 -c "import json;print(len(json.load(open('uploaded.json'))))")
  fl=$(cat FAILED.log 2>/dev/null | wc -l | tr -d " ")
  echo "$(date '+%F %T') 已出图 ${have}/${total}，已上传 ${up}，失败跳过 ${fl}，本次新出 $((have-start_have))" > PROGRESS.txt
}
while true; do
  # 闸门在就停下让路（跟 run-images.sh 同一套闸门文件，别再用 touch PAUSE）
  if gate_active; then
    echo "[$(date +%T)] 检测到出图闸门，本轮让路，等 60 秒再看" >> $LOG
    sleep 60
    continue
  fi
  # 只在 GPU 没有别的出图进程时才开工
  if pgrep -f 'gen-images-batch.py|mflux-generate' | grep -vx $$ >/dev/null; then sleep 60; continue; fi
  if awk "BEGIN{exit !($(avail) < 6)}"; then echo "[$(date +%T)] 内存不足，等5分钟" >> $LOG; sleep 300; continue; fi
  n=$BATCH
  if [ "$MAX" -gt 0 ]; then left=$((MAX-(`ls png/*.png | wc -l`-start_have))); [ $left -le 0 ] && break; [ $left -lt $n ] && n=$left; fi
  $PY gen-images-batch.py $n --batch $n >> $LOG 2>&1
  node to-webp.mjs >> $LOG 2>&1
  node upload-r2.mjs >> $LOG 2>&1
  node make-review.mjs >> $LOG 2>&1
  node upload-review.mjs >> $LOG 2>&1
  progress
  rem=$(python3 -c "
import json,os
fl={l.split()[0] for l in open('FAILED.log')} if os.path.exists('FAILED.log') else set()
print(sum(1 for l in open('jobs.jsonl') if l.strip() and not os.path.exists((j:=json.loads(l))['out']) and j['id'] not in fl))")
  [ "$rem" = "0" ] && break
done
sleep 95; node to-webp.mjs >> $LOG 2>&1; node upload-r2.mjs >> $LOG 2>&1; node make-review.mjs >> $LOG 2>&1; node upload-review.mjs >> $LOG 2>&1
progress; echo "[$(date +%T)] 结束，用时 $(( $(date +%s)-t0 ))s" >> $LOG
