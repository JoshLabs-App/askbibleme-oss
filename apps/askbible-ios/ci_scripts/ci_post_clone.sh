#!/bin/sh
# Xcode Cloud 克隆完仓库后自动跑（JOSHUA 2026-12-13「现在就一起搬」）：
# 装 Node → 构建内核与内置热更包（同 Mac 上 npm run build:kernel）→ 从 R2 取内置素材（场景视频、内置音乐）。
# 需要在 Xcode Cloud 工作流的 Environment 里加机密变量：
#   ASKBIBLE_PACK_SIGNING_KEY_PEM_B64   热更包签名私钥 primary.pem 的 base64（Mac：base64 -i primary.pem | pbcopy）
# 苹果签名证书由 Xcode Cloud 自动管理，不用导出。
set -eu
REPO="${CI_PRIMARY_REPOSITORY_PATH:-$(cd "$(dirname "$0")/../../.." && pwd)}"
cd "$REPO"

brew install node@22 >/dev/null
export PATH="$(brew --prefix node@22)/bin:$PATH"
node --version

if [ -n "${ASKBIBLE_PACK_SIGNING_KEY_PEM_B64:-}" ]; then
  KEY="$(mktemp)"
  printf '%s' "$ASKBIBLE_PACK_SIGNING_KEY_PEM_B64" | base64 -D > "$KEY"
  chmod 600 "$KEY"
  export ASKBIBLE_PACK_SIGNING_KEY="$KEY"
else
  echo "warning: 没有 ASKBIBLE_PACK_SIGNING_KEY_PEM_B64，内置热更包不签名，这个包不能上架"
  export ASKBIBLE_ALLOW_UNSIGNED_PACK=1
fi

npm ci
(cd kernel && npm ci)
npm run prebuild
npm run build:kernel
node scripts/native-media.mjs fetch ios

[ -n "${KEY:-}" ] && rm -f "$KEY"
echo "ci_post_clone 完成"
