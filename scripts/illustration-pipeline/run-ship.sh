#!/bin/bash
# 上架流水线：出图跟上 → 接入数据 → 机器反审 → 提交 → 推远端 → 本机发布
#
# 关键：deploy-direct.sh 用 origin/main 的 SHA 构建，本地提交不推远端就不会上线。
# 批量期按「新增张数阈值」分批发布，避免每张都跑一次发布（构建 + 门禁 + 测速约 20 分钟）。
#
# 2026-12-21 修的两个坑（都让本脚本一直发不出去）：
#   1. macOS 自带 bash 3.2 里 `$PREV，` 这种「变量名紧跟多字节字符」的写法会被
#      并进变量名里 → set -u 直接报 unbound variable 退出。脚本里所有变量一律 ${} 包起来。
#   2. 原来用 .ship-last-count 记「上次发了多少」，那文件里存的是章节总数（1139），
#      跟图片数不是一个量纲，差值永远是负数 → 永远够不到阈值。现在改成拿
#      「上次发布那份 extra.json」跟当前工作区逐条比对（ship-diff.mjs），口径自洽。
set -u

REPO=/Users/joshua/Desktop/APP/圣经项目/01AskBible
TEMP=/Users/joshua/Desktop/APP/TEMP/AskBible-TEMP/batchall
LOG=$TEMP/ship-loop.log
LOCKDIR=$TEMP/ship-loop.lock
MIN_NEW=${MIN_NEW:-120}     # 距上次发布至少新增多少张才发一次
MAX_LOAD=${MAX_LOAD:-9}     # 机器忙到 load 高于这个值就不跑发布（见下面「负载门槛」）
DATA_FILES="data/read-illustrations-extra.json data/read-illustrations.json data/read-illustration-routes.json"

log() { echo "[$(date '+%m-%d %H:%M:%S')] $*" >> "$LOG"; }

# 负载门槛：发布里的速度门禁要开无头 Chrome 测体感速度，机器一忙就测不准。
#   实测（2026-12-21）：同一份线上代码、同一个脚本，load 4-9 之间反复测出
#   map.frame.p95 = 16.8 / 33.4 / 66.7ms（全是 16.67ms 的整数倍 = 丢 vsync），
#   同一份代码不可能既 16.8 又 133 —— 这是 CPU 争抢下的测量噪声，不是产品退化。
#   而 13:01 / 13:45 / 14:21 三轮发布失败时测到的 133ms，正是「发布进程自己构建 +
#   起 wrangler + 跑 Chrome，把机器压忙，然后自己把自己测超标」。
#   所以门槛放在跑发布之前：机器不闲就不发，等闲了原样重跑，不改任何标准。
#   门槛取 9：本机 18 核，常驻进程（syncthing / 出图 / Orca）基线 load 就有 5-7，
#   门槛太低会永远等不到；9 能拦住「发布进程自己压出来的高负载」，又不被常驻进程卡死。
current_load() {
  # macOS 取 1 分钟负载；取不到就当忙（宁可等，不硬发）
  sysctl -n vm.loadavg 2>/dev/null | awk '{print $2}' | cut -d. -f1
}

# 只允许一个上架进程在跑（macOS 没有 flock，用 mkdir 当锁）
if ! mkdir "$LOCKDIR" 2>/dev/null; then
  log "已有上架进程在跑，跳过本轮"
  exit 0
fi
trap 'rmdir "$LOCKDIR" 2>/dev/null' EXIT

log "=== 上架轮次开始 ==="

# 失败后冷却 20 分钟（2026-12-22 加）：发布门禁里同一项（地图每帧 p95）连着拦下，每次整轮测速要 15-25 分钟，
# 期间出图被闸门停着。机器环境没变时，3 分钟后重跑结果一样，只会让出图和重画一直停摆。
# 冷却只是把重试从每 3 分钟放到每 20 分钟；门槛、标准都没动。
LAST_FAIL0=$(grep "❌ 发布失败" "$LOG" 2>/dev/null | tail -1 | sed -n 's/^\[\(.*\)\] .*/\1/p')
if [ -n "$LAST_FAIL0" ]; then
  FAIL_AGO0=$(( $(date +%s) - $(date -j -f "%m-%d %H:%M:%S" "$LAST_FAIL0" +%s 2>/dev/null || echo 0) ))
  if [ "$FAIL_AGO0" -lt 1200 ]; then
    log "⏸ 上次发布失败才 $((FAIL_AGO0/60)) 分钟，冷却中（20 分钟），本轮不发"
    exit 0
  fi
fi

# 0. 负载门槛：机器忙就不发。放在最前面，省得白跑一轮构建 + 门禁，
#    也避免「发布进程自己把机器压忙 → 自己把自己测超标」的死循环。
LOAD=$(current_load)
if [ -z "${LOAD}" ]; then
  log "⏸ 取不到系统负载，本轮不发（等下一轮）"
  exit 0
fi
if [ "${LOAD}" -gt "${MAX_LOAD}" ]; then
  log "⏸ 机器忙（load ${LOAD} > ${MAX_LOAD}），本轮不发，等下一轮"
  # 出图在跑时给发布让路（2026-12-22 加）：重画和待发布的下架同时存在时，出图会把 load 一直顶在门槛之上，
  # 发布永远等不到窗口。这里只在出图确实在跑、且没有闸门时，落一个 4 分钟的短闸门，
  # 下一轮（3 分钟后）负载降下来就能发；用不上就 4 分钟后自动解锁，出图继续。门槛本身不动。
  LAST_FAIL=$(grep "❌ 发布失败" "$LOG" 2>/dev/null | tail -1 | sed -n 's/^\[\(.*\)\] .*/\1/p')
  FAIL_AGO=999999
  if [ -n "$LAST_FAIL" ]; then FAIL_AGO=$(( $(date +%s) - $(date -j -f "%m-%d %H:%M:%S" "$LAST_FAIL" +%s 2>/dev/null || echo 0) )); fi
  # 刚失败过（40 分钟内）就不让路：同一个门禁项反复拦下时，让路只会白白拖慢出图
  if [ "$FAIL_AGO" -gt 2400 ] && pgrep -f gen-images-batch >/dev/null 2>&1 && [ ! -f "$TEMP/PAUSE.images" ]; then
    printf '#created %s\n#max_age 4\n发布让路（短）：出图在跑，load 高于门槛，让一轮给发布。4 分钟自动解锁。\n' "$(date +%s)" > "$TEMP/PAUSE.images"
    log "已给出图落 4 分钟短闸门，让发布抢窗口"
  fi
  exit 0
fi
log "机器负载 load ${LOAD}（门槛 ${MAX_LOAD}），继续"

# 1. 接入数据（只把已出图且已转 webp 且传到 R2 的写进 extra.json）
cd "$TEMP" || exit 1
node build-extra.mjs >> "$LOG" 2>&1
cd "$REPO" || exit 1

# 2. 重跑主数据生成 + 机器反审（--strict：有任何 WARN 就不上架）
node tools/gen-read-illustrations.mjs >> "$LOG" 2>&1
if ! node tools/check-read-illustrations.mjs --strict >> "$LOG" 2>&1; then
  log "❌ 机器反审未过（--strict），本轮不上架"
  exit 1
fi

# 3. 有没有真变化？—— 跟「上次成功发布」那份比，不是跟 git HEAD 比。
#    2026-12-21 修：原来用 `git diff --quiet $DATA_FILES`（工作区 vs HEAD）判断，
#    于是「提交成功但推送/发布失败」的那批数据被当成「没变化」跳过，
#    结果是：数据在 origin/main 上，线上却是旧版，循环再跑一万轮也发不出去。
#    口径改成 ship-diff.mjs（上次成功发布的那份 vs 当前工作区），跟发布基准自洽。
NEW=$(node "$TEMP/ship-diff.mjs" | tail -1)
case "$NEW" in
  ''|*[!0-9]*)
    log "❌ 算不出新增数（得到「${NEW}」），本轮不上架"
    exit 1 ;;
esac
if [ "$NEW" -eq 0 ]; then
  log "无新图，跳过本轮"
  exit 0
fi
log "本轮可发布 ${NEW} 条（阈值 ${MIN_NEW}）"

# 4a. 出图暂停时阈值自动失效（2026-12-22 修）
#     为什么：攒批阈值（120 张）是「出图在跑」时用来省发布次数的 —— 出图每 37 秒一张，
#     攒够 120 张才跑一次发布（一次发布 20 分钟）。可一旦出图被闸门暂停（人工长期让路，
#     如给高路讲道转录让 CPU），新图就**不会再来**，攒批永远攒不满。
#     实测（2026-12-22 20:44）：PAUSE.hold 让路期间，NEH 8 + PRO 25 共 33 张已出图、
#     已传 R2、已写进 extra.json，却因为「33 < 120」被每轮跳过，卡了整整一个下午；
#     线上正式站读经页看不到这 33 张，画廊里却有（画廊读 uploaded.json，页面读 extra.json）。
#     闸门还有 47 小时才解锁 → 这 33 张会一直卡到明天。
#     修法：出图处于暂停状态时，阈值视为 0 —— 有多少发多少，攒批的省时逻辑在停工时没有意义。
#     闸门是否有效按它自己的 #created/#max_age 判断（跟出图侧同一套口径），过期闸门不算暂停。
pause_gate_active() {
  local f created age max
  for f in "$TEMP/PAUSE.images" "$TEMP/PAUSE.hold"; do
    [ -f "$f" ] || continue
    created=$(head -1 "$f" 2>/dev/null | sed -n 's/^#created \([0-9]*\)$/\1/p')
    [ -n "$created" ] || created=$(stat -f %m "$f" 2>/dev/null)
    max=$(sed -n 's/^#max_age \([0-9]*\)$/\1/p' "$f" 2>/dev/null | head -1)
    case "$f" in
      *PAUSE.hold) [ -n "$max" ] || max=2880 ;;
      *) [ -n "$max" ] || max=90 ;;
    esac
    [ -n "$created" ] || continue
    age=$(( ( $(date +%s) - created ) / 60 ))
    if [ "$age" -le "$max" ]; then
      echo "$f"
      return 0
    fi
  done
  return 1
}

PAUSED_BY=$(pause_gate_active || true)
if [ -n "$PAUSED_BY" ]; then
  log "出图处于暂停状态（闸门 ${PAUSED_BY}），攒批阈值失效，本轮有多少发多少（${NEW} 条）"
  MIN_NEW=0
fi

# 4b. 收尾：出图跑完了就别再等阈值，否则最后不足 120 张的一批永远发不出去
#     判断口径 = jobs.jsonl 里还有没有「本地没出图」的章（出图脚本自己维护这个清单）
REMAIN=$(node -e "
const fs=require('fs');
try{
  const jobs=fs.readFileSync('$TEMP/jobs.jsonl','utf8').split('\n').filter(Boolean).map(l=>JSON.parse(l));
  console.log(jobs.filter(j=>!fs.existsSync('$TEMP/'+j.out)).length);
}catch(e){ console.log('999999'); }
")
if [ "${REMAIN}" = "0" ]; then
  log "出图已全部完成（jobs 剩余 0），本轮无条件发布（不再等阈值）"
elif [ "${NEW}" -lt "${MIN_NEW}" ]; then
  log "新增不足 ${MIN_NEW} 张（还有 ${REMAIN} 张没出），等下一轮"
  exit 0
fi

# 5. 提交 + 推远端（发布脚本按 origin/main 构建，不推不生效）
#    2026-12-21 修（两个坑，都让本脚本一直发不出去）：
#    (1) 原来直接 `git push origin HEAD:main`，别的线（文案 worker 等）先推了 main，
#        这里就变成 non-fast-forward 拒绝，而且**每一轮都会撞同一个错，永远发不出去**。
#        改成：先 fetch，把 origin/main 合并进来再推。
#        用 merge 不用 rebase：rebase 要求工作区干净，会跟别的会话正在改的未提交文件打架；
#        merge 允许工作区有无关的未提交改动（实测 merge 只动 docs/HANDOFF.md，不碰 scripts/release-gate.mjs）。
#    (2) 原来先 commit 再 merge。现在改成先 merge 再 commit，理由：commit 落在 origin/main 之上，
#        push 就是一次干净的快进；反过来先 commit 会多出一个「先提交、再合并」的中间提交。
#    (3) 数据文件可能已经是提交状态（上一轮 commit 成功但发布失败）→ git commit 会报
#        "nothing to commit" 直接退出，一样卡死。这里改成：有改动才 commit，没改动就沿用当前 HEAD。
git fetch origin main >> "$LOG" 2>&1 || { log "❌ fetch 失败，本轮不发布"; exit 1; }
# 本地是不是落后 origin/main（别的线推过）→ 先合并再提交
if ! git merge-base --is-ancestor origin/main HEAD 2>/dev/null; then
  log "本地落后 origin/main，先 merge 后再提交"
  if ! git merge --no-edit origin/main >> "$LOG" 2>&1; then
    log "❌ merge 冲突，本轮不发布，等下一轮"
    exit 1
  fi
fi
if ! git diff --quiet $DATA_FILES; then
  git add $DATA_FILES
  if ! git commit -m "feat(插图): 接入批量生成插图（本轮 ${NEW} 条变更）" >> "$LOG" 2>&1; then
    log "❌ 提交失败"
    exit 1
  fi
  log "已提交本轮 ${NEW} 条"
else
  log "数据文件已是提交状态，沿用当前 HEAD（上一轮已提交，本轮只发布）"
fi
SHA=$(git rev-parse HEAD)
if ! git push origin HEAD:main >> "$LOG" 2>&1; then
  log "❌ 推送失败，线上不发布"
  exit 1
fi
log "已推送 ${SHA}"

# 6. 发布（本机直发正式站 + R2 热更包）
#    测速用 5 轮取中位数：测速在本机跑无头 Chrome，机器忙时 CPU 争抢会丢 vsync，
#    帧耗时测出 16.67ms 的整数倍（噪声）。轮数多，中位数不易被偶发坏值带偏。
#    标准本身不动（budgets.json 是 JOSHUA 定死的，AI 不得放宽）。
#
#    「测速期间让出图让路」：发布门禁的体感测速必须在一台闲的机器上量才准。
#    本机的插图出图流水线一直占着 CPU（出图 + 废图检测 + webp 转换），
#    测速时它一抢 CPU，帧耗时就测出 16.67ms 的整数倍（丢 vsync），
#    会被误判成产品退化 → 发布被拦 → 下一轮出图继续抢 → 永远发不出去。
#    所以：发布前落暂停闸门让出图停下（出图有断点续跑，暂停不丢进度），
#    发布结束（成功或失败）都把闸门撤掉，出图自动接上。
#    闸门是结构性开关：文件在就停，删掉就恢复，不靠 kill 进程（launchd KeepAlive 会拉起来）。
PAUSE_FILE="$TEMP/PAUSE.images"
paused_images=0
if [ -f "$PAUSE_FILE" ]; then
  log "出图闸门已存在（$(head -1 "$PAUSE_FILE" 2>/dev/null)），沿用，不重复落"
  paused_images=1
else
  printf '发布测速让路：测速要在闲机器上量才准（出图抢 CPU 会让帧耗时测出 16.67ms 整数倍的丢 vsync 噪声，被误判成产品退化）。测速结束自动恢复。\n' > "$PAUSE_FILE"
  paused_images=1
  log "已落出图暂停闸门，测速期间出图让路"
fi
resume_images() {
  if [ -f "$PAUSE_FILE" ]; then
    rm -f "$PAUSE_FILE"
    log "已撤出图暂停闸门，出图接上"
  fi
}
trap 'resume_images; rmdir "$LOCKDIR" 2>/dev/null' EXIT

if ASKBIBLE_SPEED_RUNS=5 npm run ship >> "$LOG" 2>&1; then
  resume_images
  # 记下「已发布的是哪一份」，下一轮拿它当比对基准
  node "$TEMP/ship-diff.mjs" --snapshot >> "$LOG" 2>&1
  log "✅ 发布成功（本轮 ${NEW} 条）"
  # 发布完再清被换名的旧图：发布前线上数据还指着旧名，提前删会让线上出坏图
  cd "$TEMP" && node delete-old-r2.mjs >> "$LOG" 2>&1 && log "旧名图已清理"
else
  resume_images
  log "❌ 发布失败，见日志"
  exit 1
fi
