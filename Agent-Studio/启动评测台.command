#!/bin/zsh
set -eu
cd "$(dirname "$0")"
export PATH="/opt/homebrew/bin:/usr/local/bin:$PATH"
address="http://127.0.0.1:${STUDIO_PORT:-15504}"
if curl -fsS --max-time 2 "$address/api/health" 2>/dev/null | grep -q '"app":"agent-eval-studio"'; then
  open "$address/"
  exit 0
fi
if ! command -v node >/dev/null || ! command -v npm >/dev/null || ! node -e '
const [major,minor,patch]=process.versions.node.split(".").map(Number)
process.exit(major>=26 || major===24 && minor>=15 || major===22 && (minor>22 || minor===22 && patch>=2) ? 0 : 1)
'; then
  echo '请先安装 Node.js 22.22.2+（22 系列）、24.15+（24 系列）或 26 及以上版本，需包含 npm。'
  exit 1
fi
if [[ ! -x node_modules/.bin/promptfoo || ! -f node_modules/elkjs/package.json || ! -f node_modules/fflate/package.json || ! -f node_modules/@napi-rs/keyring/package.json ]]; then
  echo '首次运行将按锁定版本安装依赖，请保持网络连接。'
  npm ci --ignore-scripts --no-audit --no-fund
fi
echo "评测期间请保留这个窗口，浏览器入口为 $address/"
exec node studio/server.mjs --open
