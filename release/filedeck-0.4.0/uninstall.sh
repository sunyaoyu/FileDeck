#!/usr/bin/env bash
# 停止并移除 FileDeck 服务；可选择保留或彻底删除安装目录 / config.json / data/
set -euo pipefail

PURGE=0
ASSUME_YES=0
MODE_EXPLICIT=0
for arg in "$@"; do
  case "$arg" in
    --keep) PURGE=0; MODE_EXPLICIT=1 ;;
    --purge) PURGE=1; MODE_EXPLICIT=1 ;;
    --yes|-y) ASSUME_YES=1 ;;
    -h|--help)
      echo "用法：filedeck uninstall [--keep|--purge] [--yes]"
      echo "  --keep   保留安装目录、config.json、data/（默认）"
      echo "  --purge  彻底删除安装目录、config.json、data/、缓存和安装记录"
      echo "  --yes    跳过确认，适合脚本/自动化"
      exit 0
      ;;
    *) echo "未知参数：$arg" >&2; exit 2 ;;
  esac
done

META="${FILEDECK_META:-/etc/filedeck/install.env}"
if [ ! -f "$META" ]; then META="$HOME/.config/filedeck/install.env"; fi

export XDG_RUNTIME_DIR="${XDG_RUNTIME_DIR:-/run/user/$(id -u)}"
if [ -S "$XDG_RUNTIME_DIR/bus" ]; then
  export DBUS_SESSION_BUS_ADDRESS="${DBUS_SESSION_BUS_ADDRESS:-unix:path=$XDG_RUNTIME_DIR/bus}"
fi

SUDO=""
if [ "$(id -u)" -ne 0 ]; then SUDO="sudo"; fi

if [ ! -f "$META" ]; then
  # 兼容没有 install.env 的旧版部署：只移除用户/系统服务，不猜目录
  ROOT="$(cd "$(dirname "$0")/.." && pwd)"
  systemctl --user disable --now filedeck.service >/dev/null 2>&1 || true
  rm -f "$HOME/.config/systemd/user/filedeck.service"
  systemctl --user daemon-reload >/dev/null 2>&1 || true
  rm -f "$HOME/.local/bin/filedeck"
  if [ -f /etc/systemd/system/filedeck.service ]; then
    $SUDO systemctl disable --now filedeck.service >/dev/null 2>&1 || true
    $SUDO rm -f /etc/systemd/system/filedeck.service
    $SUDO systemctl daemon-reload >/dev/null 2>&1 || true
    $SUDO rm -f /usr/local/bin/filedeck
  fi
  echo "✓ 已停止并移除 FileDeck 服务（旧版模式）"
  echo "未找到 install.env，未自动删除任何文件。当前目录：$ROOT"
  echo "如确认不再使用，请手动删除该目录。"
  exit 0
fi

# shellcheck source=/dev/null
. "$META"

ROOT="${FILEDECK_ROOT:-}"
[ -n "$ROOT" ] || ROOT="$(cd "$(dirname "$0")/.." && pwd)"
ROOT="${ROOT%/}"
CONFIG="${FILEDECK_CONFIG:-$ROOT/config.json}"
SCOPE="${FILEDECK_SCOPE:-system}"
SERVICE="${FILEDECK_SERVICE:-filedeck}"
SERVICE_USER="${FILEDECK_USER:-}"
if [ "$SCOPE" = "user" ]; then
  SUDO=""
elif [ "$(id -u)" -ne 0 ]; then
  SUDO="sudo"
else
  SUDO=""
fi
META_DIR="$(dirname "$META")"

if [ -z "$SERVICE_USER" ] && [ -f "/etc/systemd/system/$SERVICE.service" ]; then
  SERVICE_USER="$(systemctl show -p User --value "$SERVICE" 2>/dev/null || true)"
fi
SERVICE_HOME=""
if [ -n "$SERVICE_USER" ]; then
  SERVICE_HOME="$(getent passwd "$SERVICE_USER" | cut -d: -f6 || true)"
fi
CACHE_DIR="${SERVICE_HOME:+$SERVICE_HOME/.cache/filedeck}"
if [ -z "$CACHE_DIR" ]; then CACHE_DIR="$HOME/.cache/filedeck"; fi

echo "FileDeck 卸载"
echo "  安装目录：$ROOT"
echo "  配置文件：$CONFIG"
echo "  数据目录：$ROOT/data"
echo "  安装记录：$META"
echo "  终端缓存：$CACHE_DIR"
echo

if [ "$MODE_EXPLICIT" -eq 0 ] && [ "$PURGE" -eq 0 ] && [ "$ASSUME_YES" -eq 0 ] && [ -t 0 ]; then
  echo "请选择卸载方式："
  echo "  1) 保留安装目录、config.json 和 data/（默认）"
  echo "  2) 彻底删除安装目录、config.json、data/、缓存和安装记录"
  read -r -p "选择 [1/2，默认 1]: " choice
  case "${choice:-1}" in
    2|purge) PURGE=1 ;;
    *) PURGE=0 ;;
  esac
fi

if [ "$PURGE" -eq 1 ] && [ "$ASSUME_YES" -eq 0 ]; then
  if [ ! -t 0 ]; then
    echo "--purge 在非交互环境需要同时加 --yes" >&2
    exit 1
  fi
  read -r -p "将永久删除上述目录和数据，输入 DELETE 确认：" confirm
  if [ "$confirm" != "DELETE" ]; then
    echo "已取消，未做任何修改。"
    exit 1
  fi
fi

# 停止并移除服务
if [ "$SCOPE" = "user" ]; then
  systemctl --user disable --now "$SERVICE" >/dev/null 2>&1 || true
  rm -f "$HOME/.config/systemd/user/$SERVICE.service"
  systemctl --user daemon-reload >/dev/null 2>&1 || true
  rm -f "$HOME/.local/bin/filedeck"
  echo "✓ 已停止并移除用户级 FileDeck 服务"
else
  if [ "$(id -u)" -ne 0 ]; then SUDO="sudo"; else SUDO=""; fi
  $SUDO systemctl disable --now "$SERVICE" >/dev/null 2>&1 || true
  $SUDO rm -f "/etc/systemd/system/$SERVICE.service"
  $SUDO systemctl daemon-reload >/dev/null 2>&1 || true
  $SUDO rm -f /usr/local/bin/filedeck
  echo "✓ 已停止并移除系统级 FileDeck 服务"
fi

# 安装记录不再保留；这样卸载后不会留下“已安装”的假象
$SUDO rm -f "$META"
$SUDO rmdir "$META_DIR" 2>/dev/null || true
# 清理旧位置的记录（如果存在）
[ "$META_DIR" = "/etc/filedeck" ] || $SUDO rm -f /etc/filedeck/install.env 2>/dev/null || true
[ "$META_DIR" = "$HOME/.config/filedeck" ] || rm -f "$HOME/.config/filedeck/install.env" 2>/dev/null || true

if [ "$PURGE" -eq 0 ]; then
  echo
  echo "✓ 已保留安装目录、config.json 和 data/：$ROOT"
  echo "  以后重新安装可继续使用这些配置和数据。"
  exit 0
fi

case "$ROOT" in
  ""|"/"|"/opt"|"/home"|"/usr"|"/etc"|"$HOME")
    echo "拒绝删除不安全的安装目录：$ROOT" >&2
    exit 1
    ;;
esac

echo
echo "==> 删除安装目录和配置数据"
$SUDO rm -rf "$ROOT"
$SUDO rm -f "$CONFIG" 2>/dev/null || true
$SUDO rm -rf "$CACHE_DIR" 2>/dev/null || true
$SUDO rm -rf "$META_DIR" 2>/dev/null || true

echo "✓ 已彻底卸载 FileDeck"
echo "  已删除：$ROOT"
echo "  已删除安装记录：$META"
echo "  已清理缓存：$CACHE_DIR"
echo "  用户文件目录（例如 /home 下的个人文件）未受影响。"
