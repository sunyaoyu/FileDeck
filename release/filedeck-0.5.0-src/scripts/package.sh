#!/usr/bin/env bash
# 构建可分发安装包（不包含开发依赖；运行依赖 ws / qrcode-terminal 已内置）
set -euo pipefail
ROOT="$(cd "$(dirname "$0")/.." && pwd)"
cd "$ROOT"
VERSION="$(node -p "require('./package.json').version")"
OUT="${OUT_DIR:-$ROOT/release}"
NAME="filedeck-$VERSION"
STAGE="$OUT/$NAME"
SRC_NAME="$NAME-src"
SRC_STAGE="$OUT/$SRC_NAME"

echo "==> 构建前端"
npm run build

echo "==> 准备 $STAGE"
rm -rf "$STAGE" "$SRC_STAGE" "$OUT/$NAME-linux-any.tar.gz" "$OUT/$NAME-linux-any.tar.gz.sha256" "$OUT/$SRC_NAME.tar.gz" "$OUT/$SRC_NAME.tar.gz.sha256"
mkdir -p "$STAGE/node_modules"

cp -a server "$STAGE/server"
cp -a dist "$STAGE/dist"
cp scripts/install.sh "$STAGE/install.sh"
cp scripts/uninstall.sh "$STAGE/uninstall.sh"
cp scripts/filedeck "$STAGE/filedeck"
cp scripts/install-node-pty.sh "$STAGE/install-node-pty.sh"
# 运行包只保留服务端真正需要的依赖；避免在 /opt 安装 node-pty 时把前端开发依赖全部装进来
node -e '
const fs = require("fs");
const p = require("./package.json");
const runtime = {
  name: p.name,
  private: true,
  version: p.version,
  type: p.type,
  scripts: { start: p.scripts.start },
  dependencies: { "qrcode-terminal": p.dependencies["qrcode-terminal"], ws: p.dependencies.ws },
  optionalDependencies: p.optionalDependencies,
  engines: p.engines,
};
fs.writeFileSync(process.argv[1], JSON.stringify(runtime, null, 2) + "\n");
' "$STAGE/package.json"
cp README.md "$STAGE/README.md" 2>/dev/null || true
cp CHANGELOG.md "$STAGE/CHANGELOG.md" 2>/dev/null || true
if [ -f docs/DEPLOY.md ]; then mkdir -p "$STAGE/docs"; cp docs/DEPLOY.md "$STAGE/docs/DEPLOY.md"; fi
if [ -d docs/screenshots ]; then
  mkdir -p "$STAGE/docs/screenshots"
  if command -v convert >/dev/null 2>&1; then
    for f in docs/screenshots/*.png; do
      [ -f "$f" ] || continue
      convert "$f" -resize '960x>' -colors 128 -strip "$STAGE/docs/screenshots/$(basename "$f")" || cp "$f" "$STAGE/docs/screenshots/"
    done
  else
    cp -a docs/screenshots/. "$STAGE/docs/screenshots/"
  fi
fi

# 校验 README 中引用的本地图片都存在
if [ -f "$STAGE/README.md" ]; then
  while IFS= read -r img; do
    [ -n "$img" ] || continue
    case "$img" in http://*|https://*|/*) continue ;; esac
    [ -f "$STAGE/$img" ] || { echo "✗ README 图片缺失：$img" >&2; exit 1; }
  done < <(grep -oE 'docs/screenshots/[^)]+' "$STAGE/README.md" | sort -u)
fi
[ -f "$STAGE/dist/icon.svg" ] || { echo "✗ dist/icon.svg 缺失" >&2; exit 1; }
[ -f "$STAGE/dist/manifest.webmanifest" ] || { echo "✗ dist/manifest.webmanifest 缺失" >&2; exit 1; }

for dep in ws qrcode-terminal; do
  [ -d "node_modules/$dep" ] || { echo "✗ 缺少运行依赖 node_modules/$dep" >&2; exit 1; }
  cp -a "node_modules/$dep" "$STAGE/node_modules/$dep"
done

chmod 755 "$STAGE/install.sh" "$STAGE/uninstall.sh" "$STAGE/filedeck" "$STAGE/install-node-pty.sh"
tar -czf "$OUT/$NAME-linux-any.tar.gz" -C "$OUT" "$NAME"
sha256sum "$OUT/$NAME-linux-any.tar.gz" > "$OUT/$NAME-linux-any.tar.gz.sha256"

echo "==> 准备源码包 $SRC_STAGE"
mkdir -p "$SRC_STAGE"
cp -a src server public scripts docs "$SRC_STAGE/"
cp package.json package-lock.json index.html vite.config.ts tsconfig.json "$SRC_STAGE/"
cp README.md "$SRC_STAGE/README.md" 2>/dev/null || true
cp CHANGELOG.md "$SRC_STAGE/CHANGELOG.md" 2>/dev/null || true
cp .gitignore "$SRC_STAGE/.gitignore" 2>/dev/null || true
tar -czf "$OUT/$SRC_NAME.tar.gz" -C "$OUT" "$SRC_NAME"
sha256sum "$OUT/$SRC_NAME.tar.gz" > "$OUT/$SRC_NAME.tar.gz.sha256"

echo
echo "✓ 安装包：$OUT/$NAME-linux-any.tar.gz"
ls -lh "$OUT/$NAME-linux-any.tar.gz" "$OUT/$SRC_NAME.tar.gz"
echo
echo "✓ 源码包：$OUT/$SRC_NAME.tar.gz"
cat "$OUT/$NAME-linux-any.tar.gz.sha256"
cat "$OUT/$SRC_NAME.tar.gz.sha256"
