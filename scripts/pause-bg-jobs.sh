#!/usr/bin/env bash
# 本机后台重活流水线「让路」闸门（AskBible 发布用）。
#
# ── 为什么需要 ──────────────────────────────────────────────────────────
# 发布门禁的体感测速必须在一台**闲的机器**上量才准。本机的插图出图流水线
# （出图 + 废图检测 + webp 转换）一直占着 CPU，测速时它一抢 CPU，无头 Chrome
# 就会丢 vsync，帧耗时测出 16.67ms 的整数倍（16.8 / 33.4 / 50.1 / 66.7…）——
# 那是测量噪声，不是产品退化，却会被门禁拦下。
#
# 结果是死循环：出图在跑 → 发布被拦 → 下一轮出图继续跑 → 永远发不出去。
# 2026-12-21 实测：地图帧 p95 测出 50.1ms（= 3×16.67ms）、翻章 405ms，
# 都被误判成产品退化；同一份代码在闲机器上测是 33.4ms 达标。
#
# 解法**不是放宽标准**（docs/perf/budgets.json 是 JOSHUA 定死的，AI 不得放宽），
# 而是**测速期间让出图让路**：落一个闸门文件让出图停下，测完（成功或失败）
# 都撤掉。出图有断点续跑（已出的图不丢），暂停不丢进度。
#
# 闸门是**结构性开关**：文件在就停，删掉就恢复 —— 不靠 kill 进程
# （launchd KeepAlive 会立刻把 kill 掉的进程拉起来）。
#
# ── 用法 ────────────────────────────────────────────────────────────────
#   scripts/pause-bg-jobs.sh pause    # 落发布测速闸门（PAUSE.images，90 分钟自动解锁）
#   scripts/pause-bg-jobs.sh resume   # 撤发布测速闸门
#   scripts/pause-bg-jobs.sh status   # 看两个闸门的状态
#   scripts/pause-bg-jobs.sh hold [分钟] [原因]  # 落长期让路闸门（PAUSE.hold，默认 2880 分钟=48h）
#   scripts/pause-bg-jobs.sh unhold            # 撤长期让路闸门
#
# 两个闸门**互不覆盖**（2026-12-21 修）：
#   PAUSE.images —— 发布测速让路，发布脚本落、测完删，默认 90 分钟自动解锁。
#   PAUSE.hold   —— 长期让路（如给高路讲道转录让路 48 小时），人工落，
#                   默认 2880 分钟自动解锁。
# 为什么必须分开：原先只有一个 PAUSE.images。发布脚本一落闸门就把人工让路的
# 闸门顶掉了，测完再删掉它 —— 48 小时的让路当场失效，出图抢回 CPU。
#
# 超时时间写在**闸门文件自己身上**（第二行 #max_age <分钟>），不靠环境变量：
# 环境变量随启动方式而变（实测 run-all.sh 那条就没继承到 2880，
# 于是 48 小时让路被当成默认 90 分钟提前解锁）。
#
# 单独成文件而不是写在 deploy-direct.sh 里，是因为发布脚本会「用发布提交里的
# 那一版重新执行自己」（保证门禁与代码同版）。如果让路逻辑只活在发布脚本里，
# 重跑到一个还没这段逻辑的旧提交时，让路就没了 —— 正好在最需要的时候失效。
# 独立文件由两版都调用，机制不会随版本回退。
#
# 云端发布（GitHub Actions）没有本机流水线，这套自动跳过。
set -euo pipefail

GATE_DIR="${ASKBIBLE_PAUSE_GATE_DIR:-$HOME/Desktop/APP/TEMP/AskBible-TEMP/batchall}"
GATE_FILE="${ASKBIBLE_PAUSE_GATE_FILE:-$GATE_DIR/PAUSE.images}"
HOLD_FILE="${ASKBIBLE_PAUSE_HOLD_FILE:-$GATE_DIR/PAUSE.hold}"
ACTION="${1:-status}"

pause() {
  [ -n "${GITHUB_ACTIONS:-}" ] && return 0
  [ -f "$GATE_FILE" ] && { echo "闸门已存在（$(head -1 "$GATE_FILE" 2>/dev/null)），沿用，不覆盖。"; return 0; }
  local dir
  dir="$(dirname "$GATE_FILE")"
  [ -d "$dir" ] || { echo "没有这条流水线，跳过（$dir 不存在）。"; return 0; }
  # 第一行 #created <unix 秒>：出图侧据此判断闸门是否超时（防闸门残留导致出图永久停摆）。
  # 第二行 #max_age 90：本闸门自己的超时（发布测速让路，一轮测速 ~25 分钟）。
  printf '#created %s\n#max_age 90\n发布测速让路：测速要在闲机器上量才准（出图抢 CPU 会让帧耗时测出 16.67ms 整数倍的丢 vsync 噪声，被误判成产品退化）。测速结束自动恢复。\n' "$(date +%s)" > "${GATE_FILE}"
  echo "已让本机后台出图流水线让路（${GATE_FILE}）。"
}

resume() {
  [ -n "${GITHUB_ACTIONS:-}" ] && return 0
  [ -f "$GATE_FILE" ] || return 0
  rm -f "$GATE_FILE"
  echo "已恢复本机后台出图流水线。"
}

# 长期让路：给别的线（如高路讲道转录）让出 CPU，默认 48 小时自动解锁。
hold() {
  [ -n "${GITHUB_ACTIONS:-}" ] && return 0
  local minutes="${1:-2880}"
  local reason="${2:-给别的线让出 CPU}"
  [ -d "$GATE_DIR" ] || { echo "没有这条流水线，跳过（$GATE_DIR 不存在）。"; return 0; }
  if [ -f "$HOLD_FILE" ]; then
    # 已有闸门就只更新超时与原因，不改 created（保持原定的解锁时刻）
    printf '#created %s\n#max_age %s\n长期让路：%s\n' \
      "$(sed -n 's/^#created \([0-9]*\)$/\1/p' "$HOLD_FILE" | head -1)" \
      "$minutes" "$reason" > "${HOLD_FILE}"
    echo "长期让路闸门已在，更新超时为 ${minutes} 分钟（${HOLD_FILE}）。"
    return 0
  fi
  printf '#created %s\n#max_age %s\n长期让路：%s\n' "$(date +%s)" "$minutes" "$reason" > "${HOLD_FILE}"
  echo "已落长期让路闸门（${HOLD_FILE}），${minutes} 分钟后自动解锁。"
}

unhold() {
  [ -n "${GITHUB_ACTIONS:-}" ] && return 0
  [ -f "$HOLD_FILE" ] || return 0
  rm -f "$HOLD_FILE"
  echo "已撤长期让路闸门（${HOLD_FILE}）。"
}

status() {
  if [ -f "$GATE_FILE" ]; then
    echo "发布测速闸门在（$(head -1 "$GATE_FILE" 2>/dev/null)）"
  else
    echo "发布测速闸门不在"
  fi
  if [ -f "$HOLD_FILE" ]; then
    echo "长期让路闸门在（$(head -1 "$HOLD_FILE" 2>/dev/null)）"
  else
    echo "长期让路闸门不在"
  fi
}

case "$ACTION" in
  pause) pause ;;
  resume) resume ;;
  hold) hold "${2:-}" "${3:-}" ;;  unhold) unhold ;;
  status) status ;;
  *) echo "用法：$0 {pause|resume|status|hold [分钟] [原因]|unhold}" >&2; exit 1 ;;
esac
