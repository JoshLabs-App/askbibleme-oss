#!/usr/bin/env bash
# 构建唯一纯静态内核（kernel/）与边缘薄 SEO Worker（workers/askbible-edge），直发正式站 askbible-web（xd.askbible.me）。
# 两处跑：Mac 上 `npm run ship`，或合入 main 后 GitHub Actions（.github/workflows/release.yml，JOSHUA 2026-12-13 定云端发布）。
# 同步上传 R2 v4/app-pack/ 供新版 iOS/Android 不死壳静默无感热更（v3/app-pack/ 已为旧壳永久冻结）。
set -euo pipefail
ROOT="${ASKBIBLE_DEPLOY_ROOT:-$(cd "$(dirname "$0")/.." && pwd)}"
cd "$ROOT"

# ── 防「运行中改脚本」自伤 ──────────────────────────────────────────────
# bash 是**逐段读**脚本的：它记住读到第几字节，下一次从那儿接着读。
# 所以「发布正在跑的时候改了 scripts/deploy-direct.sh」，改完的下一轮 bash 会从
# 旧的字节位置继续读，跨过新加的函数定义、直接撞上函数调用 →
# `xxx: command not found`，整轮门禁白跑（2026-12-21 实测踩过）。
# 解法：启动时把脚本自己复制一份，之后一律跑那份副本。仓库里的文件随便改，
# 本轮不受影响。副本用完即删（EXIT trap）。
if [ -z "${ASKBIBLE_DEPLOY_SELF_COPY:-}" ] && [ -f "$0" ]; then
  SELF_COPY="$(mktemp "${TMPDIR:-/tmp}/askbible-deploy-self.XXXXXX")"
  cp "$0" "$SELF_COPY"
  chmod +x "$SELF_COPY"
  export ASKBIBLE_DEPLOY_SELF_COPY=1
  # ROOT 必须显式传过去：副本在 /tmp 里，`dirname "$0"` 会指向临时目录，
  # 算出错的 ROOT → 找不到 scripts/… → 整轮发布秒退（2026-12-21 实测踩过）。
  export ASKBIBLE_DEPLOY_ROOT="$ROOT"
  trap 'rm -f "$SELF_COPY"' EXIT
  bash "$SELF_COPY" "$@"
  exit $?
fi

if [ "${1:-}" = --remote ]; then
  echo '没有 --remote：云端发布走 GitHub Actions（.github/workflows/release.yml），合入 main 或在 Actions 页手动运行。' >&2
  exit 1
fi

# 测速轮数可配（默认 3 轮，与现状一致）：测速在本机跑无头 Chrome，机器忙时 CPU 争抢会丢 vsync，
# 帧耗时测出 16.67ms 的整数倍（1×/2×/3×/4×/8×）——那是测量噪声，不是产品退化；多测几轮取中位数更稳。
# 只调轮数，标准本身一个字都不动（docs/perf/budgets.json 是 JOSHUA 定死的，AI 不得放宽）。
SPEED_RUNS="${ASKBIBLE_SPEED_RUNS:-3}"
case "$SPEED_RUNS" in
  ''|*[!0-9]*)
    echo "❌ ASKBIBLE_SPEED_RUNS 必须是整数轮数（1–10），现值「${SPEED_RUNS}」" >&2
    exit 1 ;;
esac
SPEED_RUNS_N="$(printf '%s' "$SPEED_RUNS" | sed 's/^0*//')"   # 去前导零，避免 08 被当成八进制
SPEED_RUNS_N="${SPEED_RUNS_N:-0}"
if [ "$SPEED_RUNS_N" -lt 1 ] || [ "$SPEED_RUNS_N" -gt 10 ]; then
  echo "❌ ASKBIBLE_SPEED_RUNS 必须是 1–10 之间的整数轮数（默认 3），现值「${SPEED_RUNS}」" >&2
  exit 1
fi
SPEED_RUNS="$SPEED_RUNS_N"
echo "测速轮数：${SPEED_RUNS} 轮（ASKBIBLE_SPEED_RUNS，可设 1–10；标准不动）"

# 门禁：模块边界 / 文件体积，未过不上线
node scripts/check-boundaries.mjs

REF="${1:-main}"
# 合并请求预检（.github/workflows/release-precheck.yml）直接给要查的提交；其余照旧取 origin/<分支> 最新一版
if [ -n "${ASKBIBLE_GATE_SHA:-}" ]; then
  SHA="$(git rev-parse "$ASKBIBLE_GATE_SHA")"
else
  git fetch -q origin "$REF"
  SHA="$(git rev-parse "origin/$REF")"
fi
# 本机这份发布脚本可能落后：一律改用本次发布提交里的那一版重新执行，保证门禁与发布流程跟代码同版
#
# 注意：reexec 发生在下面所有让路逻辑**之前**，所以让路不能只靠这个脚本里的调用 ——
# 重跑到一个还没这段逻辑的旧提交时，让路就没了。
# 因此让路的**判定权**放在出图侧：出图流水线自己看「测速中」标记决定让路，
# 出图侧代码不在 reexec 范围内，永远是本机最新那版。发布脚本只负责写标记。
# 标记文件：$HOME/Desktop/APP/TEMP/AskBible-TEMP/batchall/PAUSE.images
# 出图侧（run-images.sh / gen-images-batch.py）每张图之间查一次，十几秒内让路。
PAUSE_GATE_MARKER="${ASKBIBLE_PAUSE_GATE_FILE:-$HOME/Desktop/APP/TEMP/AskBible-TEMP/batchall/PAUSE.images}"
mark_speed_gate_start() {
  [ -n "${GITHUB_ACTIONS:-}" ] && return 0
  local dir
  dir="$(dirname "$PAUSE_GATE_MARKER")"
  [ -d "$dir" ] || return 0
  # 第一行写 #created <unix 秒>：出图侧据此判断闸门是否超时（防闸门残留导致出图永久停摆）。
  # 第二行写 #max_age 90：本闸门自己的超时（一轮测速 ~25 分钟，90 分钟足够宽松）。
  # 本闸门只管「发布测速让路」；人工的长期让路走另一个文件 PAUSE.hold，互不覆盖
  # （原先共用一个文件，发布脚本一落闸门就把长期让路顶掉，测完再删掉，48 小时让路当场失效）。
  printf '#created %s\n#max_age 90\n发布测速让路：测速要在闲机器上量才准（出图抢 CPU 会让帧耗时测出 16.67ms 整数倍的丢 vsync 噪声，被误判成产品退化）。测速结束自动恢复。\n' "$(date +%s)" > "$PAUSE_GATE_MARKER"
  echo "已让本机后台出图流水线让路（${PAUSE_GATE_MARKER}）。"
}
mark_speed_gate_end() {
  [ -n "${GITHUB_ACTIONS:-}" ] && return 0
  [ -f "$PAUSE_GATE_MARKER" ] || return 0
  rm -f "$PAUSE_GATE_MARKER"
  echo "已恢复本机后台出图流水线。"
}
if [ -z "${ASKBIBLE_DEPLOY_REEXEC:-}" ] && ! git show "$SHA:scripts/deploy-direct.sh" | cmp -s - "$0"; then
  # 落闸门必须在 reexec **之前**：重跑到旧提交时那个版本没有让路调用，
  # 闸门若在这之后才落，旧版跑测速时出图还在抢 CPU —— 正好在最需要的时候失效。
  # 出图侧每张图之间查一次闸门，所以这里落下之后十几秒内就生效。
  mark_speed_gate_start
  SELF="$(mktemp "${TMPDIR:-/tmp}/askbible-deploy-direct.XXXXXX")"
  git show "$SHA:scripts/deploy-direct.sh" > "$SELF"
  echo "本机发布脚本与 $REF@${SHA:0:7} 不同，改用发布提交里的版本执行。"
  # 不再 exec（exec 后无法清理 SELF 临时副本）：改跑子进程，结束后无条件删掉，中断也走 EXIT trap 删（2026-12-21）
  # trap 要同时清两份临时文件：SELF（发布提交里的脚本副本）和 SELF_COPY（启动时的自复制副本）。
  # 少了 SELF_COPY 那份就是新的临时文件泄漏（同「发布脚本临时目录泄漏」那个坑）。
  trap 'rm -f "$SELF" "${SELF_COPY:-}"; mark_speed_gate_end' EXIT
  set +e
  ASKBIBLE_DEPLOY_REEXEC=1 ASKBIBLE_DEPLOY_ROOT="$ROOT" bash "$SELF" "$@"
  status=$?
  set -e
  rm -f "$SELF"
  trap - EXIT
  mark_speed_gate_end
  exit "$status"
fi
# 门禁：速度 / 体积 / 版面标准（docs/perf/budgets.json）不许未经 JOSHUA 同意放宽
git show "$SHA:docs/perf/budgets.json" > /dev/null 2>&1 && node scripts/release-gate.mjs --repo "$ROOT" --only ratchet

if [ ! -d node_modules ] || ! git show "$SHA:package-lock.json" | cmp -s - package-lock.json; then
  echo '本地依赖与发布提交不一致；请先补齐依赖。不会回退云端构建。' >&2
  exit 1
fi

REAL_NM="$(cd "$ROOT/node_modules" && pwd -P)"
REAL_KERNEL_NM="$(cd "$ROOT/kernel/node_modules" && pwd -P)"
TMP="$(mktemp -d "${TMPDIR:-/tmp}/askbible-edge-deploy.XXXXXX")"
GATE_PID=""
# ── 本机后台出图流水线让路闸门 ──────────────────────────────────────────
# 发布门禁的体感测速必须在一台**闲的机器**上量才准。本机的插图出图流水线
# （出图 + 废图检测 + webp 转换）一直占着 CPU，测速时它一抢 CPU，无头 Chrome
# 就会丢 vsync，帧耗时测出 16.67ms 的整数倍（16.8 / 33.4 / 50.1 / 66.7…）——
# 那是测量噪声不是产品退化，却会被门禁拦下。
# 结果是死循环：出图在跑 → 发布被拦 → 下一轮出图继续跑 → 永远发不出去。
#
# 解法不是放宽标准（budgets.json 是 JOSHUA 定死的，AI 不得放宽），而是
# **测速期间让出图让路**：落一个闸门文件让出图停下，测完（成功或失败）都撤掉。
# 出图有断点续跑（已出的图不丢），暂停不丢进度。
#
# 判定权在出图侧（出图侧代码不在发布脚本的 reexec 范围内，永远是本机最新那版），
# 这个脚本只负责写/撤标记。
PAUSE_GATE_TOOL="${ASKBIBLE_PAUSE_GATE_TOOL:-$ROOT/scripts/pause-bg-jobs.sh}"
pause_background_jobs() {
  [ -f "$PAUSE_GATE_TOOL" ] && { bash "$PAUSE_GATE_TOOL" pause || true; return 0; }
  mark_speed_gate_start
}
resume_background_jobs() {
  [ -f "$PAUSE_GATE_TOOL" ] && { bash "$PAUSE_GATE_TOOL" resume || true; return 0; }
  mark_speed_gate_end
}
cleanup() {
  local status=$?
  [ -n "$GATE_PID" ] && kill "$GATE_PID" 2>/dev/null || true
  resume_background_jobs
  # 兜底撤闸门：直接删文件，不依赖任何函数。cleanup 会在重跑到旧提交时执行，
  # 那个版本可能没有 mark_speed_gate_end；闸门残留会让出图永远停着。
  [ -n "${GITHUB_ACTIONS:-}" ] || rm -f "$PAUSE_GATE_MARKER" 2>/dev/null || true
  # 成功/失败/中断一律清理暂存目录，不再失败时保留 2G 产物（2026-12-21 修临时目录泄漏）。
  # gate-wrangler.log 是唯一失败路径不回显的日志，删之前先带出末尾 20 行供排查；其余日志失败时已各自 tail/cat。
  if [ "$status" -ne 0 ] && [ -f "$TMP/gate-wrangler.log" ]; then
    echo "— gate-wrangler.log 末尾 20 行 —" >&2
    tail -20 "$TMP/gate-wrangler.log" >&2
  fi
  [ -n "$TMP" ] && rm -rf "$TMP"
}
trap cleanup EXIT

git archive "$SHA" -- . | tar -x -C "$TMP"
find "$TMP" -type l -delete
cd "$TMP"

if [ "$(uname -s)" = Darwin ]; then
  cp -cR "$REAL_NM" node_modules
  cp -cR "$REAL_KERNEL_NM" kernel/node_modules
else
  cp -a "$REAL_NM" node_modules
  cp -a "$REAL_KERNEL_NM" kernel/node_modules
fi

# 按影响范围发布（JOSHUA 2026-12-24）：ASKBIBLE_SHIP_SCOPE=full（默认，不确定就是它）| light。
# light 只省「全量回归类」：多端一致/查重/视口/动效、老用户升级、上线后的全套页面检查（改按 ASKBIBLE_GATE_ITEMS 只测受影响项）。
# 「必跑」一项不省：边界与标准棘轮、对拍导出、tsc、单元测试、构建与产物校验、数据门禁、预览自检、正式站核对、热更包核对。
# 动公共代码 / 数据结构 / 登录 / 付费 / 被 JOSHUA 点名全量时不要用 light；写错的值一律当 full。
SHIP_SCOPE="${ASKBIBLE_SHIP_SCOPE:-full}"
[ "$SHIP_SCOPE" = light ] || SHIP_SCOPE=full
echo "发布范围：${SHIP_SCOPE}（ASKBIBLE_SHIP_SCOPE=light 为按影响范围；默认 full）"
# 动效/tsc/单测会读 public 场景图与 data/bible/uploads/*.json——这些大文件在 R2 资产批里、
# 不进 Git，git archive 临时目录里没有；门禁前先按 check 入口同序拉回，否则动效 still
# 加载失败、类型检查必挂（2026-12-26 ship 卡点）。prebuild 再拉哈希一致跳过，不增总量。
FETCH_NODE_OPTS=""
[ -f "$HOME/bin/cf-wrangler-net.mjs" ] && FETCH_NODE_OPTS="--import=file://$HOME/bin/cf-wrangler-net.mjs --no-network-family-autoselection"
NODE_OPTIONS="$FETCH_NODE_OPTS" node scripts/fetch-assets.mjs --batch public-media
NODE_OPTIONS="$FETCH_NODE_OPTS" node scripts/fetch-assets.mjs --batch data-json
if [ "$SHIP_SCOPE" = full ]; then
# 门禁：多端一致 + 查重 + U-9 视口 + T-9 场景动效（在本次发布的同一份代码上查，先于构建，快速失败）
node scripts/release-gate.mjs --repo "$TMP" --only parity,dupes,viewport,motion
# 门禁：老用户升级（D-377，同听到 D-317）——老用户的 Service Worker 不许把配置 / 数据卡在旧版本
npm run -s check:upgrade
else
  echo "[light] 跳过 parity/dupes/viewport/motion 与 check:upgrade（全量回归类）。"
fi
# 门禁：对拍导出校验 + 根目录类型检查 + 单元测试（D-545：云端 CI 已关，这三项只剩这里自动跑；约 20 秒）
node scripts/check-harness-exports.mjs
node scripts/write-app-build-meta.mjs > /dev/null
node node_modules/typescript/bin/tsc --noEmit
npm test --silent

export NEXT_PUBLIC_APP_BUILD_ID="$SHA"
export NODE_ENV=production
export CLOUDFLARE_ACCOUNT_ID="${CLOUDFLARE_ACCOUNT_ID:-652050e08d4a384c7cbe975ea02fb52c}"
if [ -z "${CLOUDFLARE_API_TOKEN:-}" ] && [ -f "$HOME/.config/cloudflare/token" ]; then
  CLOUDFLARE_API_TOKEN="$(tr -d '[:space:]' < "$HOME/.config/cloudflare/token")"
  export CLOUDFLARE_API_TOKEN
fi

echo "1/5 构建静态数据与唯一静态内核 $REF @ $SHA …"
STAMP="$(date -u +%Y%m%d)-${SHA:0:7}"
export ASKBIBLE_BUNDLE_ID="$STAMP"
# 第几次发布：线上上一次的 releaseNo + 1，从 1108 起（界面显示 V1108；JOSHUA 2026-12-10「就从1108开始」）
PREV_RELEASE_NO="$(curl -fsS --max-time 15 https://askbible.me/pack-manifest.json 2>/dev/null | node -e 'let s="";process.stdin.on("data",d=>s+=d).on("end",()=>{try{const n=Number(JSON.parse(s).releaseNo);process.stdout.write(String(Number.isFinite(n)&&n>0?n:0))}catch{process.stdout.write("0")}})' || echo 0)"
if [ "${PREV_RELEASE_NO:-0}" -ge 1108 ] 2>/dev/null; then ASKBIBLE_RELEASE_NO=$((PREV_RELEASE_NO + 1)); else ASKBIBLE_RELEASE_NO=1108; fi
export ASKBIBLE_RELEASE_NO
echo "本次发布编号 V${ASKBIBLE_RELEASE_NO}"
# D-364：热更清单 builtAt 用本次提交时间（临时目录是 git archive 导出的，没有 .git，只能这里传进去）
export ASKBIBLE_PACK_BUILT_AT="$(git -C "$ROOT" log -1 --format=%cI "$SHA")"
[ -n "$ASKBIBLE_PACK_BUILT_AT" ] || { echo "取不到提交时间（${SHA}），停止发布" >&2; exit 1; }
# 听到讲道每次发布都按线上已发布的听到目录现取（D-380）：不再依赖有人先在 Mac 上手动重建并提交索引；
# 取不到或比已提交的少了讲道章节就保留已提交的索引，不让上游出错把讲道冲掉。
node scripts/gen-companion-index.mjs --remote --keep-on-fail
# 静态数据一律按本次提交从头生成（约 10 秒），不拷本机 public/ 旧目录（D-539：旧目录曾把刚上线的 30 位人物冲掉）
NODE_OPTIONS="$FETCH_NODE_OPTS" npm run prebuild
# prebuild 的 fetch-assets 会把 data/companion/companion-index.json 覆盖回 R2 资产版，
# 与上面 --remote 生成并同步到原生目录的新索引不一致（2026-12-27 ship 卡点）；
# prebuild 后重跑一次远程生成并重新拆分 public 分片，三处回到同一版。
node scripts/gen-companion-index.mjs --remote --keep-on-fail
node scripts/gen-companion-index.mjs --emit-public
# 发布前数据一致性（D-380）：1189 章齐全、新约每章有讲道、音频都是 https、66 卷分片与索引逐章一致
node scripts/check-companion-data.mjs --require-shards
# 更新说明格式（探索页底部 + 新版轻提示读 lib/explore/release-notes.json）
node scripts/check-release-notes.mjs
# 门禁：每张生成图在 CDN 上必须真的存在（2026-12-22 加）
#   这条挡的是「数据说有这张图、线上其实没有」：换名表 r2-versions.json 一丢，
#   接入脚本就会拼出已被删掉的旧文件名，数据照旧指向它 → 页面出坏图。
#   判定必须看 content-type（要 image/webp）：td.askbible.me 之类对任意路径都回
#   200 + HTML 兜底页，只看状态码会被骗过去。查不到的（网络抖动）不当成缺失，只提示。
if ! node tools/check-read-illustrations.mjs --online; then
  echo "❌ 生成图线上核验未过（CDN 上有图缺失或查不到），本次不发布" >&2
  exit 1
fi
(cd kernel && npm run build)
node tools/build-app-pack.mjs --bundle-id "$STAMP"
node tools/build-app-pack.mjs --check
if ! grep -Fq "$STAMP" kernel/dist-pack/assets/index-*.js; then
  echo "❌ 产物强校验失败：kernel/dist-pack/assets/index-*.js 未包含预期 bundleId ($STAMP)" >&2
  exit 1
fi
node tools/build-edge-assets.mjs
node scripts/check-static-bundles.mjs dist-edge-assets
# O-44：带上线上上一版 assets/，发版传播期间旧页面不白屏
node tools/carry-previous-edge-assets.mjs
node tools/prerender-snapshots.mjs dist-edge-assets

# 体积 / 版面溢出 / 阅读 / 流程剧本 / 体感速度（docs/perf/README.md「上线后检查」）：
# 先上线、后检查（D-554，JOSHUA 2026-12-24「我们所有的圣经软件都这样子，先上架了，然后再去跑检查」）。
# 在本机起一份和线上同一套 Worker + 产物来测；标准和上限没变，没过照样 exit 1，只是那时新版已经在线上。
# 云端机器快慢不稳，速度只报警（JOSHUA 2026-12-13「按这个改」）。
SPEED_LATER=""
[ -n "${ASKBIBLE_CI_RELEASE:-}${ASKBIBLE_GATE_ONLY:-}" ] && [ "${GITHUB_ACTIONS:-}" = true ] && SPEED_LATER=1
GATE_ITEMS="weight,overflow,reading,flows,speed"
[ -n "$SPEED_LATER" ] && GATE_ITEMS="weight,overflow,reading,flows"
# 要不要测速必须在上线前比好：上线后线上就是本次提交，比不出差别，会被误判成「只改了文字」。
# >>> 只改了文字就不测速（D-553，JOSHUA 2026-12-24「改规则，现在就发」）
# 由 scripts/release-scope.mjs 拿线上版本和本次提交逐个文件比出来，没有人工开关；
# 必须「正常退出 + 明确说不测速」两样都有才跳过，脚本出错、比不出来都照旧测速。只少测速这一项，其它门禁一项不少。
if SCOPE_LINE="$(node scripts/release-scope.mjs --repo "$ROOT" --sha "$SHA")" && [[ "$SCOPE_LINE" == "[测速] 这次不测速："* ]]; then
  SPEED_LATER=""
  GATE_ITEMS="weight,overflow,reading,flows"
fi
echo "${SCOPE_LINE:-[测速] 这次要测速：判断脚本没有给出结果。}"
# light：上线后只测受影响项（ASKBIBLE_GATE_ITEMS，默认 reading,overflow；可选 weight,overflow,reading,flows,speed）。
# 测速是否做仍由上面的 release-scope 判断；light 下想测速要把 speed 写进 ASKBIBLE_GATE_ITEMS。
if [ "$SHIP_SCOPE" = light ]; then
  GATE_ITEMS="${ASKBIBLE_GATE_ITEMS:-reading,overflow}"
  case "$GATE_ITEMS" in *[!a-z,]*|'') echo "❌ ASKBIBLE_GATE_ITEMS 只能是 weight,overflow,reading,flows,speed 的逗号组合" >&2; exit 1 ;; esac
  SPEED_LATER=""
  case ",$GATE_ITEMS," in *,speed,*) SPEED_LATER=1; GATE_ITEMS="$(printf '%s' "$GATE_ITEMS" | sed -E 's/(^|,)speed(,|$)/\2/;s/^,//')"; [ -n "$GATE_ITEMS" ] || GATE_ITEMS=reading ;; esac
  echo "[light] 上线后检查：${GATE_ITEMS}${SPEED_LATER:+ + 测速（只报警）}"
fi
# <<< 只改了文字就不测速
stop_gate_server() {
  [ -n "$GATE_PID" ] && kill "$GATE_PID" 2>/dev/null || true
  GATE_PID=""
  node "$ROOT/scripts/free-port.mjs" "$GATE_PORT" > /dev/null 2>&1 || true
}
run_page_checks() {
  local status=0
  GATE_PORT="$(node -e "const n=require('net');const s=n.createServer();s.listen(0,'127.0.0.1',()=>{console.log(s.address().port);s.close();});" 2>/dev/null || echo 8799)"
  node "$ROOT/scripts/free-port.mjs" "$GATE_PORT" > /dev/null 2>&1 || true
  WRANGLER_SEND_METRICS=false "$TMP/node_modules/.bin/wrangler" dev -c workers/askbible-edge/wrangler.toml --local --ip 127.0.0.1 --port "$GATE_PORT" < /dev/null > "$TMP/gate-wrangler.log" 2>&1 &
  GATE_PID=$!
  for _ in $(seq 1 90); do curl -fsS -o /dev/null "http://127.0.0.1:$GATE_PORT/" 2>/dev/null && break; sleep 1; done
  # 测速前让本机后台出图让路（见上面 pause_background_jobs 一节）；只有速度项受 CPU 争抢影响，放在整组前最简单。
  pause_background_jobs
  node scripts/release-gate.mjs --base "http://127.0.0.1:$GATE_PORT" --only "$GATE_ITEMS" --runs "$SPEED_RUNS" || status=1
  if [ -n "$SPEED_LATER" ] && [ -z "${ASKBIBLE_GATE_ONLY:-}" ]; then
    node scripts/release-gate.mjs --base "http://127.0.0.1:$GATE_PORT" --only speed --speed-warn-only --runs "$SPEED_RUNS" || true
  fi
  stop_gate_server
  resume_background_jobs
  return "$status"
}
if [ -n "${ASKBIBLE_GATE_ONLY:-}" ]; then
  if ! run_page_checks; then echo '预检没过（只预检，没有上传任何东西）。按上面的提示修。' >&2; exit 1; fi
  echo "发布预检通过（${SHA:0:7}）；只预检，不上传。"
  exit 0
fi

BASE_NODE_OPTS="${NODE_OPTIONS:-}"
CF_PATCH_FLAG=""
[ -f "$HOME/bin/cf-wrangler-net.mjs" ] && CF_PATCH_FLAG="--import=file://$HOME/bin/cf-wrangler-net.mjs"

PACK_CHANNEL="${ASKBIBLE_PACK_CHANNEL:-stable}"
WRANGLER="$TMP/node_modules/.bin/wrangler"

# 先发预览站、自检、再上正式站（JOSHUA 2026-12-13「按这个改」）：
# 新版 Worker 先以「不接流量」的版本上传，拿到预览地址跑自检；不过就停，正式站和热更包都不动。
echo "2/5 上传新版 Worker 到预览（不接正式流量）…"
UPLOAD_LOG="$TMP/versions-upload.log"
UPLOADED=0
for pass in 1 2 3; do
  if [ "$pass" = "2" ]; then
    NET_FLAG="$CF_PATCH_FLAG --no-network-family-autoselection --dns-result-order=ipv4first"
  else
    NET_FLAG="$CF_PATCH_FLAG --no-network-family-autoselection"
  fi
  if (cd workers/askbible-edge && NODE_OPTIONS="$NET_FLAG $BASE_NODE_OPTS" WRANGLER_SEND_METRICS=false "$WRANGLER" versions upload --message "V${ASKBIBLE_RELEASE_NO} $SHA") > "$UPLOAD_LOG" 2>&1; then
    UPLOADED=1
    break
  fi
  tail -20 "$UPLOAD_LOG"
  if [ "$pass" -lt 3 ]; then
    echo "第 ${pass} 轮上传网络波动，切换双栈策略重试（$((pass + 1))/3）…"
    sleep $((pass * 2))
  fi
done
cat "$UPLOAD_LOG"
[ "$UPLOADED" = "1" ] || exit 1
VERSION_ID="$(sed -n 's/.*Worker Version ID: *\([0-9a-f-]\{36\}\).*/\1/p' "$UPLOAD_LOG" | head -1)"
PREVIEW_URL="$(grep -Eo 'https://[A-Za-z0-9.-]+\.workers\.dev' "$UPLOAD_LOG" | head -1)"
if [ -z "$VERSION_ID" ] || [ -z "$PREVIEW_URL" ]; then
  echo "❌ 取不到新版本号或预览地址，停止发布（正式站没动）。" >&2
  exit 1
fi
echo "预览站：${PREVIEW_URL}（版本 ${VERSION_ID}）"

echo "3/5 预览站自检（版本号、首页、读经、人物、搜索）…"
SMOKE_OK=0
for pass in 1 2 3; do
  # 刚上传的预览地址可能要几秒才生效
  if node scripts/preview-smoke.mjs --base "$PREVIEW_URL" --expect-id "$SHA"; then SMOKE_OK=1; break; fi
  [ "$pass" -lt 3 ] && { echo "预览自检没过，等 20 秒再试（$((pass + 1))/3）…"; sleep 20; }
done
if [ "$SMOKE_OK" != "1" ]; then
  echo "❌ 预览站自检不通过：没上正式站，热更包也没上传。预览地址 $PREVIEW_URL 可以直接打开查看。" >&2
  exit 1
fi

# 防旧盖新（D-539）：构建这几分钟里别的会话可能已发了更新的版本；线上版本不在本次提交的历史里就停，热更包和正式站都不动
node "$TMP/scripts/check-not-older.mjs" --repo "$ROOT" --sha "$SHA"

echo "4/5 同步上传 R2 静默热更包 (askbible-media/v4/app-pack/ · channel=${PACK_CHANNEL} · v3 已冻结) …"
NODE_OPTIONS="$CF_PATCH_FLAG --no-network-family-autoselection $BASE_NODE_OPTS" node tools/upload-app-pack-r2.mjs --track v4 --channel "$PACK_CHANNEL"

echo "5/5 预览通过的版本上正式站 (askbible-web -> xd.askbible.me，版本 $VERSION_ID) …"
DEPLOYED=0
for pass in 1 2 3; do
  if [ "$pass" = "2" ]; then
    NET_FLAG="$CF_PATCH_FLAG --no-network-family-autoselection --dns-result-order=ipv4first"
  else
    NET_FLAG="$CF_PATCH_FLAG --no-network-family-autoselection"
  fi
  if (cd workers/askbible-edge && NODE_OPTIONS="$NET_FLAG $BASE_NODE_OPTS" WRANGLER_SEND_METRICS=false "$WRANGLER" versions deploy "$VERSION_ID@100%" --message "V${ASKBIBLE_RELEASE_NO} $SHA" --yes); then
    DEPLOYED=1
    break
  fi
  if [ "$pass" -lt 3 ]; then
    echo "第 ${pass} 轮上线网络波动，切换双栈策略重试（$((pass + 1))/3）…"
    sleep $((pass * 2))
  fi
done
[ "$DEPLOYED" = "1" ] || exit 1
echo "出问题一键退回上一版：GitHub Actions 里手动运行 Release，选 rollback；或 Mac 上 (cd workers/askbible-edge && npx wrangler rollback)。"

# 发布后核对正式站（2026-12-15 JOSHUA「这一块变成以后发版的检查」）：线上必须是本次提交、关键页面活着。
# 刚上线时边缘可能还在传播，失败等 30 秒复核一次；复核仍不过 = 发布失败，停在这里让人回滚，不继续后续步骤。
RELEASE_VERIFY_OK=0
for pass in 1 2; do
  if node scripts/release-verify.mjs --base https://xd.askbible.me --expect-id "$SHA" --assets dist-edge-assets; then RELEASE_VERIFY_OK=1; break; fi
  [ "$pass" -lt 2 ] && { echo "正式站核对未过，等 30 秒边缘传播后复核一次…"; sleep 30; }
done
if [ "$RELEASE_VERIFY_OK" != "1" ]; then
  echo "❌ 正式站核对不通过：线上版本号不是本次提交或关键页面打不开。先回滚（GitHub Actions Release 选 rollback）再排查。" >&2
  exit 1
fi

# 发布后门禁（D-377，同听到 D-315/D-318）：用安卓真实请求头逐文件核对线上热更包（Cloudflare 改写 HTML 会让安卓整包拒收）
if [ "$PACK_CHANNEL" = stable ]; then
  # 刚部署时边缘节点可能还在传播（2026-12-12 1.0.105 发布误报 404 停在这里、漏出安卓包）：失败就等 60 秒复核一次
  EXPECT_BUNDLE_ID="$STAMP" npm run -s check:pack || { echo "热更包核对未过，等 60 秒边缘传播后复核一次…"; sleep 60; EXPECT_BUNDLE_ID="$STAMP" npm run -s check:pack; }
fi

# 发布后核对（D-380）：线上 66 卷伴读分片与本次索引一致，原生壳跨域取数（含 304 回源）都带跨域头
node scripts/check-companion-data.mjs --live https://askbible.me --rev "$SHA"

# D-308 安卓安装包随发布自动上线：build.gradle 的 versionName 比线上 version.json 新时，
# 用本次发布的同一份代码打包上传（deploy_android.py），版本没变就跳过（网页改动靠应用内后台更新，不用重出安装包）。
AND_DIR="apps/askbible-android"
LOCAL_VER="$(sed -n 's/.*versionName = "\(.*\)".*/\1/p' "$AND_DIR/app/build.gradle.kts" | head -1)"
ONLINE_VER="$(curl -fsS --max-time 15 https://media.askbible.me/version.json | sed -n 's/.*"version": *"\([^"]*\)".*/\1/p')"
if [ -n "${ASKBIBLE_SKIP_ANDROID:-}" ]; then
  if [ -n "$LOCAL_VER" ] && [ "$LOCAL_VER" != "$ONLINE_VER" ]; then
    echo "::warning::安卓 $LOCAL_VER 比线上 ${ONLINE_VER:-未知} 新，云端不出安装包：请在 Mac 上跑 python3 ~/bin/deploy_android.py"
  fi
elif [ -n "$LOCAL_VER" ] && [ "$LOCAL_VER" != "$ONLINE_VER" ]; then
  echo "安卓 $LOCAL_VER 比线上 ${ONLINE_VER:-未知} 新：自动打包上传安装包…"
  # 不进 git 的背景视频、音乐和签名配置从主目录带过来，否则安装包会缺内容或签不上
  for rel in app/src/main/assets/nature app/src/main/assets/music local.properties; do
    [ -e "$ROOT/$AND_DIR/$rel" ] && cp -cRP "$ROOT/$AND_DIR/$rel" "$AND_DIR/$(dirname "$rel")/" 2>/dev/null || cp -RP "$ROOT/$AND_DIR/$rel" "$AND_DIR/$(dirname "$rel")/" 2>/dev/null || true
  done
  # 1.0.103 曾因发布目录没有 assets/nature 打出缺背景视频的包：缺了直接停
  [ -n "$(ls -A "$AND_DIR/app/src/main/assets/nature" 2>/dev/null)" ] || { echo "缺 assets/nature 背景视频（不进 git，需在 $ROOT/$AND_DIR 下备好），停止出安卓包" >&2; exit 1; }
  python3 "$HOME/bin/deploy_android.py" --config "$TMP/.android-deploy.json"
else
  echo "安卓版本 ${LOCAL_VER:-?} 与线上相同，不重出安装包。"
fi

echo "已上线 V${ASKBIBLE_RELEASE_NO}（/api/app-build id=${SHA}），正式站核对已通过。现在补跑上线后检查：${GATE_ITEMS}"
if ! run_page_checks; then
  echo "❌ V${ASKBIBLE_RELEASE_NO} 已在线上，但上线后检查没过（见上面「×」那几行）。默认尽快修好再发一版；影响用户使用就先退回上一版：(cd workers/askbible-edge && npx wrangler rollback)。" >&2
  exit 1
fi
echo "发布完成：V${ASKBIBLE_RELEASE_NO} 已上线，上线后检查全部通过。"
