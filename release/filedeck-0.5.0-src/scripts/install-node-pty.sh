#!/usr/bin/env bash
# 为已安装的 FileDeck 安装原生终端 node-pty（兼容 npm 12 的 install-scripts 策略）
set -euo pipefail

PREFIX="${1:-/opt/filedeck}"
if [ ! -d "$PREFIX" ]; then
  echo "安装目录不存在：$PREFIX" >&2
  exit 1
fi
if [ "$(id -u)" -ne 0 ]; then
  echo "请用 sudo 运行：sudo bash $0 $PREFIX" >&2
  exit 1
fi
if ! command -v npm >/dev/null 2>&1; then
  echo "缺少 npm。不要直接 apt install npm，NodeSource 的 nodejs 包已经自带 npm，单独装 npm 可能冲突。" >&2
  echo "NodeSource 安装的 Node：sudo apt install -y nodejs" >&2
  echo "发行版自带的 Node：sudo apt install -y npm" >&2
  exit 1
fi

for t in gcc make python3; do
  if ! command -v "$t" >/dev/null 2>&1; then
    echo "缺少编译工具 $t，请先安装：sudo apt install -y build-essential python3" >&2
    exit 1
  fi
done

# 国内网络从 nodejs.org 下载 node-gyp 头文件容易超时；允许环境变量覆盖
export NODEJS_ORG_MIRROR="${NODEJS_ORG_MIRROR:-https://npmmirror.com/mirrors/node}"
echo "==> Node.js 头文件镜像：$NODEJS_ORG_MIRROR"

if [ "$PREFIX" = "/opt/filedeck" ]; then
  SERVICE_USER="$(systemctl show -p User --value filedeck 2>/dev/null || true)"
fi
[ -n "${SERVICE_USER:-}" ] || SERVICE_USER="${SUDO_USER:-$(stat -c '%U' "$PREFIX")}"
SERVICE_GROUP="$(id -gn "$SERVICE_USER" 2>/dev/null || echo "$SERVICE_USER")"

echo "==> 安装目录：$PREFIX"
echo "==> 服务用户：$SERVICE_USER:$SERVICE_GROUP"

cd "$PREFIX"
# 运行包只声明 ws / qrcode-terminal / node-pty，不会把开发依赖装进来
npm install --no-save --omit=dev node-pty

# npm 12 默认阻止 install/postinstall 脚本，先批准再强制重建原生模块
if npm install-scripts --help >/dev/null 2>&1; then
  npm install-scripts approve node-pty || true
fi
npm rebuild node-pty --foreground-scripts

# 避免 npm 以 root 运行后 node_modules 归 root，导致普通用户无法再装依赖
chown -R "$SERVICE_USER:$SERVICE_GROUP" "$PREFIX/node_modules" 2>/dev/null || true
chown "$SERVICE_USER:$SERVICE_GROUP" "$PREFIX/package.json" "$PREFIX/package-lock.json" 2>/dev/null || true

if ! node -e "import('node-pty').then(()=>process.exit(0)).catch((e)=>{console.error(e.message);process.exit(1)})"; then
  echo "node-pty 编译后仍无法加载，请检查 Node 版本与 node-gyp 输出。" >&2
  exit 1
fi

echo "==> 重启 FileDeck"
if [ "$PREFIX" = "/opt/filedeck" ] && [ -f "/etc/systemd/system/filedeck.service" ]; then
  systemctl restart filedeck
  sleep 1
  systemctl is-active filedeck || true
else
  echo "未重启服务；如为手动启动，请自行重启 node server/index.mjs"
fi

echo
echo "✓ node-pty 已安装，后续新开的终端将使用原生 PTY。"
echo "提示：升级 Node.js 后如 ABI 不匹配，重新运行本脚本，或执行："
echo "  cd $PREFIX && sudo env NODEJS_ORG_MIRROR=$NODEJS_ORG_MIRROR npm rebuild node-pty --foreground-scripts"
