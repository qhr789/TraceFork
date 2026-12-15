#!/usr/bin/env sh
set -eu
cd "$(dirname "$0")"
if ! command -v node >/dev/null; then echo '需要 Node.js 20+。也可直接打开 demo/TraceFork.html 体验本地模式。'; exit 1; fi
node -e 'if (+process.versions.node.split(".")[0]<20) process.exit(1)' || { echo '请使用 Node.js 20 或更高版本。'; exit 1; }
exec node server.js
