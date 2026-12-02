#!/usr/bin/env bash
# 前台运行（调试用）
set -euo pipefail
cd "$(dirname "$0")/.."
exec node server/index.mjs
