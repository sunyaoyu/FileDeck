#!/usr/bin/env bash
# FileDeck 通用安装器（Debian / Ubuntu / Kali / Deepin / Fedora / CentOS / Arch）
#
# 用法：
#   sudo bash install.sh
#   sudo bash install.sh --port 8090 --lan --password 'beijing2008'
#   bash install.sh --user --prefix "$HOME/.local/share/filedeck" --no-service
#   sudo bash install.sh --help
set -euo pipefail

HERE="$(cd "$(dirname "$0")" && pwd)"
if [ -f "$HERE/server/index.mjs" ]; then SRC="$HERE"; else SRC="$(cd "$HERE/.." && pwd)"; fi

PORT=8090
LAN=1
PASSWORD="beijing2008"
AUTOSTART=1
SCOPE=""
PREFIX=""
NO_SERVICE=0
NO_CLI=0
NONINTERACTIVE=0
PORT_SET=0
LAN_SET=0
PASS_SET=0

die() { echo "✗ $*" >&2; exit 1; }
say() { echo "==> $*"; }
ask() { printf '%s' "$1"; }

usage() {
  cat <<EOF
FileDeck 安装器

用法：sudo bash install.sh [选项]

  --port <端口>       网页端口，默认 8090
  --lan               允许局域网访问（绑定 0.0.0.0）
  --local             仅本机访问（绑定 127.0.0.1）
  --password <密码>   登录密码，默认 beijing2008
  --prefix <目录>     安装目录（默认 /opt/filedeck，--user 时在用户目录）
  --user              用户级安装（不需要 root；systemd 用户服务 + linger）
  --system            系统级安装（需要 root；默认）
  --no-autostart      不设置开机自启
  --no-service        只安装文件，不创建 / 启动 systemd 服务
  --no-cli            不安装 filedeck 命令（调试用）
  --fast              兼容旧参数（安装包已预构建，此参数为空操作）
  --non-interactive   不询问，使用参数或默认值
  -h, --help          显示本帮助

安装完成后：
  filedeck info        查看端口、密码、访问地址
  filedeck help        查看开关机 / 自启 / 改端口 / 改密码等命令
EOF
}

while [ $# -gt 0 ]; do
  case "$1" in
    --port) PORT="${2:-}"; PORT_SET=1; shift 2 ;;
    --port=*) PORT="${1#*=}"; PORT_SET=1; shift ;;
    --lan) LAN=1; LAN_SET=1; shift ;;
    --local) LAN=0; LAN_SET=1; shift ;;
    --password) PASSWORD="${2:-}"; PASS_SET=1; shift 2 ;;
    --password=*) PASSWORD="${1#*=}"; PASS_SET=1; shift ;;
    --prefix) PREFIX="${2:-}"; shift 2 ;;
    --user) SCOPE="user"; shift ;;
    --system) SCOPE="system"; shift ;;
    --no-autostart) AUTOSTART=0; shift ;;
    --no-service) NO_SERVICE=1; shift ;;
    --no-cli) NO_CLI=1; shift ;;
    --fast) shift ;;
    --non-interactive) NONINTERACTIVE=1; shift ;;
    -h|--help) usage; exit 0 ;;
    *) die "未知参数：$1（用 --help 查看帮助）" ;;
  esac
done

if [ -z "$SCOPE" ]; then
  if [ "$(id -u)" -eq 0 ]; then SCOPE="system"; else SCOPE="user"; fi
fi
if [ "$SCOPE" = "system" ] && [ "$(id -u)" -ne 0 ]; then
  if command -v sudo >/dev/null 2>&1; then
    say "系统级安装需要 root，正在通过 sudo 重新执行…"
    exec sudo -E bash "$0" "$@"
  fi
  die "系统级安装需要 root：请用 sudo bash install.sh，或加 --user 安装到用户目录"
fi
if [ "$SCOPE" = "user" ] && [ "$(id -u)" -eq 0 ]; then
  die "--user 请用普通用户运行，不要使用 sudo"
fi

if [ -z "$PREFIX" ]; then
  if [ "$SCOPE" = "system" ]; then PREFIX="/opt/filedeck"; else PREFIX="${XDG_DATA_HOME:-$HOME/.local/share}/filedeck"; fi
fi
if [ "$SCOPE" = "system" ]; then
  RUN_USER="${SUDO_USER:-root}"
  if [ "$RUN_USER" = "root" ]; then RUN_GROUP="root"; RUN_HOME="/root"; else RUN_GROUP="$(id -gn "$RUN_USER")"; RUN_HOME="$(getent passwd "$RUN_USER" | cut -d: -f6)"; fi
else
  RUN_USER="$(id -un)"; RUN_GROUP="$(id -gn)"; RUN_HOME="$HOME"
fi

command -v systemctl >/dev/null 2>&1 || NO_SERVICE=1

# ---------------------------------------------------------------- Node
node_ok() {
  [ -n "$1" ] && "$1" -e 'const [a,b]=process.versions.node.split(".").map(Number);process.exit(((a===20&&b>=19)||(a>=22&&(a>22||b>=12)))?0:1)' >/dev/null 2>&1
}
install_pkgs() {
  if command -v apt-get >/dev/null 2>&1; then
    apt-get update -qq && DEBIAN_FRONTEND=noninteractive apt-get install -y "$@"
  elif command -v dnf >/dev/null 2>&1; then dnf install -y "$@"
  elif command -v yum >/dev/null 2>&1; then yum install -y "$@"
  elif command -v pacman >/dev/null 2>&1; then pacman -S --noconfirm --needed "$@"
  elif command -v zypper >/dev/null 2>&1; then zypper --non-interactive install -y "$@"
  else return 1; fi
}
download_node() {
  local arch ver tar url dest
  if ! command -v curl >/dev/null 2>&1 || ! command -v xz >/dev/null 2>&1; then
    install_pkgs curl xz-utils >/dev/null 2>&1 || install_pkgs curl xz >/dev/null 2>&1 || true
  fi
  case "$(uname -m)" in
    x86_64|amd64) arch="x64"; ver="22.12.0" ;;
    aarch64|arm64) arch="arm64"; ver="22.12.0" ;;
    armv7l|armhf) arch="armv7l"; ver="20.19.0" ;;
    *) die "暂不支持当前架构 $(uname -m)，请手动安装 Node.js 20.19+ / 22.12+" ;;
  esac
  command -v curl >/dev/null 2>&1 || die "缺少 curl，无法下载 Node.js。请先安装 curl 后重试。"
  command -v tar >/dev/null 2>&1 || die "缺少 tar，无法解压 Node.js。"
  mkdir -p "$PREFIX/runtime"
  tar="node-v$ver-linux-$arch.tar.xz"
  dest="$PREFIX/runtime/node-v$ver-linux-$arch"
  if [ ! -x "$dest/bin/node" ]; then
    url="https://nodejs.org/dist/v$ver/$tar"
    say "下载 Node.js v$ver ($arch)…"
    curl -fL --retry 3 --connect-timeout 15 "$url" -o "$PREFIX/runtime/$tar"
    tar -xJf "$PREFIX/runtime/$tar" -C "$PREFIX/runtime"
    rm -f "$PREFIX/runtime/$tar"
  fi
  [ -x "$dest/bin/node" ] || die "Node.js 下载 / 解压失败"
  NODE="$dest/bin/node"
  NODE_DIR="$dest/bin"
}
ensure_node() {
  if command -v node >/dev/null 2>&1 && node_ok "$(command -v node)"; then
    NODE="$(command -v node)"; NODE_DIR="$(dirname "$NODE")"; return
  fi
  if [ "$SCOPE" = "system" ]; then
    say "安装 Node.js / npm（发行版包管理器）…"
    install_pkgs nodejs npm || true
  fi
  if command -v node >/dev/null 2>&1 && node_ok "$(command -v node)"; then
    NODE="$(command -v node)"; NODE_DIR="$(dirname "$NODE")"; return
  fi
  download_node
}

ensure_node
say "Node.js：$("$NODE" -v) ($NODE)"

# ---------------------------------------------------------------- 现有配置默认值
CONFIG="$PREFIX/config.json"
EX_PORT=""
EX_HOST=""
EX_PASS=""
if [ -f "$CONFIG" ]; then
  eval "$("$NODE" - "$CONFIG" <<'NODE'
const fs=require('fs');
try {
  const c=JSON.parse(fs.readFileSync(process.argv[2],'utf8'));
  console.log('EX_PORT='+JSON.stringify(String(c.port||8090)));
  console.log('EX_HOST='+JSON.stringify(c.host||'0.0.0.0'));
  console.log('EX_PASS='+JSON.stringify(c.password||''));
} catch {}
NODE
)"
  [ "$PORT_SET" -eq 0 ] && [ -n "$EX_PORT" ] && PORT="$EX_PORT"
  if [ "$LAN_SET" -eq 0 ] && [ -n "$EX_HOST" ]; then
    if [ "$EX_HOST" = "127.0.0.1" ]; then LAN=0; else LAN=1; fi
  fi
  [ "$PASS_SET" -eq 0 ] && [ -n "$EX_PASS" ] && PASSWORD="$EX_PASS"
fi

if [ "$NONINTERACTIVE" -eq 0 ] && [ -t 0 ]; then
  echo
  echo "──────────────── FileDeck 安装设置 ────────────────"
  ask "网页端口 [$PORT]: "; read -r ans; [ -n "$ans" ] && PORT="$ans"
  ask "允许局域网访问？[Y/n]: "; read -r ans
  case "$ans" in n|N|no|NO|off|0) LAN=0 ;; *) LAN=1 ;; esac
  ask "登录密码 [$PASSWORD]: "; read -r ans; [ -n "$ans" ] && PASSWORD="$ans"
  echo "──────────────────────────────────────────────────"
fi

case "$PORT" in *[!0-9]*|'') die "端口必须是数字：$PORT" ;; esac
if [ "$PORT" -lt 1 ] || [ "$PORT" -gt 65535 ]; then die "端口需在 1-65535"; fi
[ -n "$PASSWORD" ] || die "密码不能为空"
HOST="127.0.0.1"; [ "$LAN" -eq 1 ] && HOST="0.0.0.0"

# ---------------------------------------------------------------- 复制文件
say "安装到 $PREFIX"
mkdir -p "$PREFIX" "$PREFIX/data" "$PREFIX/data/trash"
[ -d "$SRC/server" ] && [ -f "$SRC/dist/index.html" ] || die "软件包不完整：缺少 server/ 或 dist/"
[ -f "$SRC/package.json" ] || die "软件包不完整：缺少 package.json"
rm -rf "$PREFIX/server" "$PREFIX/dist" "$PREFIX/node_modules"
cp -a "$SRC/server" "$PREFIX/server"
cp -a "$SRC/dist" "$PREFIX/dist"
cp "$SRC/package.json" "$PREFIX/package.json"
mkdir -p "$PREFIX/node_modules"
for dep in ws qrcode-terminal; do
  [ -d "$SRC/node_modules/$dep" ] || die "软件包不完整：缺少运行依赖 node_modules/$dep"
  cp -a "$SRC/node_modules/$dep" "$PREFIX/node_modules/$dep"
done
if [ -f "$SRC/uninstall.sh" ]; then cp "$SRC/uninstall.sh" "$PREFIX/uninstall.sh"; else cp "$SRC/scripts/uninstall.sh" "$PREFIX/uninstall.sh"; fi
if [ -f "$SRC/filedeck" ]; then cp "$SRC/filedeck" "$PREFIX/filedeck"; else cp "$SRC/scripts/filedeck" "$PREFIX/filedeck"; fi
chmod 755 "$PREFIX/filedeck" "$PREFIX/uninstall.sh"

FILEDECK_SETUP_PASSWORD="$PASSWORD" "$NODE" - "$CONFIG" "$PORT" "$HOST" <<'NODE'
const fs=require('fs');
const file=process.argv[2], port=Number(process.argv[3]), host=process.argv[4];
let c={};
try { c=JSON.parse(fs.readFileSync(file,'utf8')); } catch {}
c.host=host; c.port=port; c.password=process.env.FILEDECK_SETUP_PASSWORD || 'beijing2008';
c.secret=c.secret || require('crypto').randomBytes(32).toString('hex');
c.roots=Array.isArray(c.roots)&&c.roots.length?c.roots:['/'];
c.readOnly=c.readOnly===true;
c.maxUploadMB=Number(c.maxUploadMB)||2048;
c.appName=c.appName||'FileDeck';
fs.writeFileSync(file, JSON.stringify(c,null,2)+'\n', {mode:0o600});
NODE

if [ "$SCOPE" = "system" ]; then
  chown -R "$RUN_USER:$RUN_GROUP" "$PREFIX"
else
  chown -R "$RUN_USER:$RUN_GROUP" "$PREFIX" 2>/dev/null || true
fi
chmod 600 "$CONFIG"

# ---------------------------------------------------------------- CLI / 元数据
if [ "$NO_CLI" -eq 0 ]; then
  if [ "$SCOPE" = "system" ]; then CLI_DIR="/usr/local/bin"; else CLI_DIR="$HOME/.local/bin"; fi
  mkdir -p "$CLI_DIR"
  install -m 0755 "$PREFIX/filedeck" "$CLI_DIR/filedeck"
  say "已安装管理命令：$CLI_DIR/filedeck"
fi
if [ "$SCOPE" = "system" ]; then META_DIR="/etc/filedeck"; else META_DIR="$HOME/.config/filedeck"; fi
mkdir -p "$META_DIR"
META_FILE="$META_DIR/install.env"
{
  printf 'FILEDECK_ROOT=%q
' "$PREFIX"
  printf 'FILEDECK_SCOPE=%q
' "$SCOPE"
  printf 'FILEDECK_USER=%q
' "$RUN_USER"
  printf 'FILEDECK_NODE=%q
' "$NODE"
  printf 'FILEDECK_CONFIG=%q
' "$CONFIG"
  printf 'FILEDECK_SERVICE=%q
' "filedeck"
} > "$META_FILE"
chmod 644 "$META_FILE"

# ---------------------------------------------------------------- systemd
if [ "$NO_SERVICE" -eq 0 ]; then
  UNIT_ESCAPE() { printf '%s' "$1" | sed -e 's/%/%%/g' -e 's/ /\\x20/g'; }
  ESC_ROOT="$(UNIT_ESCAPE "$PREFIX")"
  ESC_NODE="$(UNIT_ESCAPE "$NODE")"
  ESC_NODE_DIR="$(UNIT_ESCAPE "$NODE_DIR")"
  ESC_HOME="$(UNIT_ESCAPE "$RUN_HOME")"
  if [ "$SCOPE" = "system" ]; then
    UNIT="/etc/systemd/system/filedeck.service"
    cat > "$UNIT" <<UNIT_EOF
[Unit]
Description=FileDeck web file browser
After=network-online.target
Wants=network-online.target
StartLimitIntervalSec=60
StartLimitBurst=5

[Service]
Type=simple
User=$RUN_USER
Group=$RUN_GROUP
WorkingDirectory=$ESC_ROOT
ExecStart=$ESC_NODE $ESC_ROOT/server/index.mjs
Environment=NODE_ENV=production
Environment=HOME=$ESC_HOME
Environment=PATH=$ESC_NODE_DIR:/usr/local/sbin:/usr/local/bin:/usr/sbin:/usr/bin:/sbin:/bin
Restart=on-failure
RestartSec=3
TimeoutStopSec=15

[Install]
WantedBy=multi-user.target
UNIT_EOF
    systemctl daemon-reload
    [ "$AUTOSTART" -eq 1 ] && systemctl enable filedeck.service >/dev/null
    systemctl restart filedeck.service
  else
    export XDG_RUNTIME_DIR="${XDG_RUNTIME_DIR:-/run/user/$(id -u)}"
    if [ -S "$XDG_RUNTIME_DIR/bus" ]; then export DBUS_SESSION_BUS_ADDRESS="unix:path=$XDG_RUNTIME_DIR/bus"; fi
    USER_UNIT_DIR="$HOME/.config/systemd/user"
    mkdir -p "$USER_UNIT_DIR"
    UNIT="$USER_UNIT_DIR/filedeck.service"
    cat > "$UNIT" <<UNIT_EOF
[Unit]
Description=FileDeck web file browser
StartLimitIntervalSec=60
StartLimitBurst=5

[Service]
Type=simple
WorkingDirectory=$ESC_ROOT
ExecStart=$ESC_NODE $ESC_ROOT/server/index.mjs
Environment=NODE_ENV=production
Environment=HOME=$ESC_HOME
Environment=PATH=$ESC_NODE_DIR:/usr/local/sbin:/usr/local/bin:/usr/sbin:/usr/bin:/sbin:/bin
Restart=on-failure
RestartSec=3
TimeoutStopSec=15

[Install]
WantedBy=default.target
UNIT_EOF
    if ! systemctl --user daemon-reload >/dev/null 2>&1; then
      echo "! 无法连接 systemd 用户实例，文件已安装，但服务未注册。" >&2
      echo "  可改用：sudo bash install.sh --system，或手动运行 $NODE $PREFIX/server/index.mjs" >&2
    else
      [ "$AUTOSTART" -eq 1 ] && systemctl --user enable filedeck.service >/dev/null
      systemctl --user restart filedeck.service
      if [ "$AUTOSTART" -eq 1 ]; then
        loginctl enable-linger "$USER" >/dev/null 2>&1 || echo "! 未能开启 linger，请手动执行：sudo loginctl enable-linger $USER"
      fi
    fi
  fi
fi

# ---------------------------------------------------------------- 健康检查
if [ "$NO_SERVICE" -eq 0 ]; then
  HEALTH_OK=0
  for _ in $(seq 1 30); do
    if "$NODE" -e "fetch('http://127.0.0.1:$PORT/healthz').then(r=>process.exit(r.ok?0:1)).catch(()=>process.exit(1))" >/dev/null 2>&1; then HEALTH_OK=1; break; fi
    sleep 0.5
  done
else
  HEALTH_OK=-1
fi

# ---------------------------------------------------------------- 安装后信息
echo
echo "──────────────────────────────────────────────"
echo "  FileDeck 安装完成"
echo "  安装目录: $PREFIX"
echo "  配置文件: $CONFIG"
echo "  服务范围: $SCOPE"
echo "  访问地址: http://127.0.0.1:$PORT"
if [ "$LAN" -eq 1 ]; then
  IP_LIST="$(hostname -I 2>/dev/null || true)"
  for ip in $IP_LIST; do
    case "$ip" in *:*) continue ;; esac
    echo "  局域网:   http://$ip:$PORT"
  done
fi
echo "  登录密码: $PASSWORD"
if [ "$NO_SERVICE" -eq 1 ]; then
  echo "  服务:     未创建（--no-service）"
  echo "  开机自启: 否"
  echo "  前台启动: cd $PREFIX && $NODE server/index.mjs"
else
  echo "  开机自启: $([ "$AUTOSTART" -eq 1 ] && echo 是 || echo 否)"
  if [ "$SCOPE" = "system" ]; then
    echo "  状态命令: sudo systemctl status filedeck"
    echo "  日志命令: sudo journalctl -u filedeck -f"
  else
    echo "  状态命令: systemctl --user status filedeck"
    echo "  日志命令: journalctl --user -u filedeck -f"
  fi
fi
if [ "$NO_CLI" -eq 0 ]; then
  echo "  管理命令: filedeck start | stop | restart | enable | disable | info | help"
fi
echo "──────────────────────────────────────────────"
if [ "$HEALTH_OK" -eq 1 ]; then echo "✓ 健康检查通过"; elif [ "$HEALTH_OK" -eq 0 ]; then echo "! 健康检查未通过，请查看日志：$( [ "$SCOPE" = system ] && echo 'sudo journalctl -u filedeck -n 50' || echo 'journalctl --user -u filedeck -n 50' )"; fi

if [ ! -d "$PREFIX/node_modules/node-pty" ]; then
  echo
  echo "提示：未安装 node-pty，终端将使用系统 script 回退。普通命令可用，但窗口缩放时 vim / htop / tmux 可能排版异常。"
  echo "如需原生 PTY："
  if command -v apt-get >/dev/null 2>&1; then
    echo "  sudo apt install -y build-essential python3"
    echo "  # 如果 npm 不存在：NodeSource 的 Node 用 sudo apt install -y nodejs，发行版 Node 用 sudo apt install -y npm"
  elif command -v dnf >/dev/null 2>&1; then
    echo "  sudo dnf install -y gcc-c++ make python3 npm"
  elif command -v pacman >/dev/null 2>&1; then
    echo "  sudo pacman -S --needed base-devel python npm"
  fi
  echo "  sudo bash $PREFIX/install-node-pty.sh"
  echo "  # 脚本默认使用 npmmirror 下载 node-gyp 头文件；可覆盖 NODEJS_ORG_MIRROR"
fi

MISSING=""
for t in soffice ffmpeg 7z pdftoppm zip script; do command -v "$t" >/dev/null 2>&1 || MISSING="$MISSING $t"; done
if [ -n "$MISSING" ]; then
  echo
  echo "可选组件未安装：$MISSING"
  echo "浏览 / 上传 / 终端基础功能不受影响；Office/视频/压缩包/PDF 缩略图会部分降级。"
  echo "安装命令："
  if command -v apt-get >/dev/null 2>&1; then echo "  sudo apt install -y libreoffice ffmpeg p7zip-full poppler-utils fonts-noto-cjk zip"
  elif command -v dnf >/dev/null 2>&1; then echo "  sudo dnf install -y libreoffice ffmpeg p7zip p7zip-plugins poppler-utils google-noto-sans-cjk-fonts zip"
  elif command -v yum >/dev/null 2>&1; then echo "  sudo yum install -y libreoffice ffmpeg p7zip p7zip-plugins poppler-utils google-noto-sans-cjk-fonts zip"
  elif command -v pacman >/dev/null 2>&1; then echo "  sudo pacman -S --needed libreoffice-still ffmpeg p7zip poppler zip noto-fonts-cjk"
  fi
fi
echo
