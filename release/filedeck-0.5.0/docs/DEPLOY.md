# FileDeck 部署、使用与运维手册

> 版本：0.5.0  
> 适用系统：Ubuntu / Debian / Kali / Deepin / Fedora / CentOS Stream / RHEL / Arch（x86_64、ARM64、ARMv7）  
> 文档更新：2026-11-25

本文档面向两类场景：

1. **维护当前这台机器**：服务已经部署在 `/home/sunyaoyu/workspace/ai-project/FileDeck`，浏览器打开 <http://172.20.135.2:8090> 即可使用。
2. **在另一台 Ubuntu / Kali ARM 上重新部署**：从装系统、装依赖、拷贝项目，到一键安装、开机自启、验证和排错，按本文从头做一遍即可。

---

## 0. 三分钟上手

### 0.1 当前机器

| 项目 | 值 |
|---|---|
| 本机地址 | <http://127.0.0.1:8090> |
| 局域网地址 | <http://172.20.135.2:8090> |
| 登录密码 | `beijing2008`（在 `config.json` 中，可在网页「设置」里修改） |
| 项目目录 | `/home/sunyaoyu/workspace/ai-project/FileDeck` |
| 服务名 | `filedeck.service`（systemd **用户级**服务） |
| 服务文件 | `~/.config/systemd/user/filedeck.service` |
| 开机自启 | 已开启 `enable` + `loginctl enable-linger` |
| Node | `v24.22.3`（`/home/sunyaoyu/.nvm/versions/node/v24.22.3/bin/node`） |
| 监听 | `0.0.0.0:8090`（所有网卡） |
| 可浏览范围 | `config.json` 中 `roots: ["/"]`，即整台机器 |

常用命令（在普通终端执行）：

~~~bash
# 如果 systemctl --user 报 “Failed to connect to bus”，先执行这两行
export XDG_RUNTIME_DIR=/run/user/$(id -u)
export DBUS_SESSION_BUS_ADDRESS=unix:path=/run/user/$(id -u)/bus

systemctl --user status filedeck     # 查看状态
systemctl --user restart filedeck    # 重启（改配置后）
systemctl --user stop filedeck       # 停止
journalctl --user -u filedeck -f     # 实时日志
curl http://127.0.0.1:8090/healthz   # 健康检查，应返回 {"ok":true}
~~~

### 0.2 新机器最短路径（发行包安装）

支持 Debian / Ubuntu / Kali / Deepin / Fedora / CentOS Stream / RHEL / Arch 等 systemd 发行版；x86_64、ARM64 和 ARMv7 都可用。

在开发机生成安装包：

~~~bash
npm run package
# release/filedeck-0.5.0-linux-any.tar.gz
# release/filedeck-0.5.0-src.tar.gz
~~~

运行时安装包和源码包会同时生成，各自带 `.sha256` 校验文件。源码包包含 `src/`、`server/`、`scripts/`、`docs/`、`package.json`、`package-lock.json`、`index.html` 和构建配置，不包含 `node_modules/`、`dist/`、`data/`、`config.json`。

把压缩包拷贝到新机器：

~~~bash
tar -xzf filedeck-0.5.0-linux-any.tar.gz
cd filedeck-0.5.0
sudo bash install.sh
~~~

源码包用法：

~~~bash
tar -xzf filedeck-0.5.0-src.tar.gz
cd filedeck-0.5.0-src
npm ci
npm run build
npm run test:ui   # 可选
npm start         # 或 npm run dev；或 sudo bash scripts/install.sh
~~~

安装器会询问：

| 设置 | 默认值 |
|---|---|
| 网页端口 | 8090 |
| 局域网访问 | 允许 |
| 登录密码 | beijing2008 |
| 开机自启 | 开启 |
| 安装目录 | /opt/filedeck |

也可以非交互安装：

~~~bash
sudo bash install.sh \
  --port 9000 \
  --lan \
  --password 'beijing2008' \
  --non-interactive
~~~

仅本机访问：

~~~bash
sudo bash install.sh --local
~~~

不需要 root 的用户级安装：

~~~bash
bash install.sh --user --prefix "$HOME/.local/share/filedeck"
~~~

安装器会自动：

1. 检测架构和发行版；
2. 使用系统已有 Node.js 20.19+ / 22.12+；不满足时尝试 apt/dnf/yum/pacman/zypper 安装，仍不满足则下载官方 Node.js 22.12.0（ARMv7 为 20.19.0）；
3. 复制预构建前端、服务端和内置运行依赖；
4. 写入 `config.json`；
5. 注册并启动 systemd 服务；
6. 执行 `/healthz` 健康检查；
7. 打印端口、密码、访问地址、配置路径、服务命令和管理命令。

安装完成后：

~~~bash
filedeck info          # 查看安装、端口、密码、访问地址
filedeck help          # 所有管理命令
filedeck status
filedeck start
filedeck stop
filedeck restart
filedeck enable        # 开机自启
filedeck disable
filedeck logs
filedeck set-port 9000 # 改端口并重启
filedeck set-password
filedeck set-lan on
filedeck set-lan off
filedeck edit          # 编辑 config.json
filedeck uninstall     # 交互选择保留或彻底删除
filedeck uninstall --keep        # 保留安装目录 / config.json / data/
filedeck uninstall --purge --yes # 彻底删除安装记录、目录、配置、数据和缓存
~~~

开发环境直接运行：

~~~bash
npm install
npm run dev
# 或
npm run build
node server/index.mjs
~~~

~~~bash
# 旧版脚本方式仍然可用（需要自己准备 Node 和 npm）
bash scripts/install.sh
~~~


---

## 1. 这个项目是什么

### 1.1 一句话

FileDeck 是一个**跑在 Linux 上的网页文件管理器 + 文件预览器**：只要浏览器能打开一个地址，就能浏览整台机器、预览常见文档、上传下载、复制剪切、回收站还原、打开终端，手机 / iPad / 另一台电脑都能用。

灵感来自美团 Tabbit 浏览器的「本地文件预览」插件，以及 FileBrowser Quantum、Filestash。

### 1.2 整体架构

~~~text
┌────────────────────────────── 浏览器（电脑 / 手机 / iPad） ──────────────────────────────┐
│  React 19 + Vite 前端（src/）                                                             │
│  文件列表 / 目录树 / 预览器 / 设置面板 / 回收站 / xterm 终端                              │
└───────────────┬───────────────────────────────────────────────┬──────────────────────────┘
                │ HTTP /api/*、/raw/*、/api/file（Range）        │ WebSocket /term
                ▼                                               ▼
┌──────────────────────────────────── Node.js 服务（server/） ─────────────────────────────┐
│  index.mjs   HTTP 路由、登录鉴权、Cookie、上传、文件操作、静态托管、WebSocket 终端           │
│  paths.mjs   路径白名单 / realpath 校验（防 ../ 和越界软链接）                             │
│  config.mjs  config.json 读写、默认配置、缓存目录、data 目录                               │
│  preview.mjs MIME / 类型判定、文本编码识别、搜索、缩略图、Office→PDF、7z 列表               │
└───────────────┬───────────────────────────────────────────────┬──────────────────────────┘
                │ 直接读写文件系统                                │ 可选外部命令
                ▼                                               ▼
        整台 Linux 文件系统                          soffice / ffmpeg / 7z / pdftoppm
        （受 roots 白名单限制）                      node-pty（终端）或 script（回退）
~~~

要点：

- **没有数据库**。所有状态都在文件系统里：配置在 `config.json`，背景图和回收站在 `data/`，转换缓存在家目录 `~/.cache/filedeck/`。
- **前后端同源**。生产环境由 Node 直接托管 `dist/` 静态文件，所以只需要一个 8090 端口。
- **预览尽量在前端做**。文本、Markdown、图片、PDF、Excel、Word、Notebook 等由浏览器渲染；只有 PPT / 旧版 Office 转换、缩略图、压缩包列表需要服务器上的可选命令。
- **终端是真正的 shell**。WebSocket 鉴权通过后，用 `node-pty` 或系统 `script` 拉起当前服务用户的 shell，权限等同于该用户。

### 1.3 功能总览

| 分类 | 能力 |
|---|---|
| 目录浏览 | 左侧懒加载目录树、列表 / 网格切换、按名称 / 大小 / 时间排序、隐藏点文件开关；所有文件夹统一高亮，当前路径及全部上级用橙红/森林绿标识；面包屑全高亮、末级强调色；地址栏（Ctrl/⌘+L，支持 `~`） |
| 收藏夹 | 目录树下方可添加「标签 + 绝对路径」，点击跳转，右键编辑 / 复制路径 / 删除；数字标签按 SCI 配色循环，相邻颜色不同；与目录树之间的分隔条可拖动高度、双击复位，背景透明度与目录树一致，数据保存在服务端 |
| 文件管理 | 新建文件 / 文件夹、拖拽上传、带进度条、覆盖确认、单文件 / 文件夹 / 多选打包下载、多选创建 ZIP、重命名、压缩文件解压到指定目录、复制 / 剪切 / 粘贴、同名自动改名、回收站、还原、永久删除、受保护目录拒绝删除 |
| 多选 | 列表 / 网格复选框、表头全选、`Ctrl/⌘ + 点击` 切换、`Shift + 点击` 范围选择、空白处鼠标拖拽划选；多选右键打包成 ZIP，文件夹递归打包 |
| 预览 | 文本 / 代码（语法高亮、UTF-8/GB18030/UTF-16 自动识别）、Markdown（大纲显示 / 隐藏 / 拖动调宽 / 跳转、透明度低10%，文字可复制）、图片（缩放 / 旋转 / 1:1）、PDF（书签目录可显示 / 隐藏 / 调宽、透明度低10%，查找、文字选中 / 复制、全屏、夜间模式、双页、连续滚动，工具栏跟随系统磨砂透明度）、音视频（Range 拖动）、Word、Excel / CSV、PPT（转 PDF）、压缩包、R Markdown、Jupyter Notebook、字体、HTML（沙箱）、十六进制 |
| 预览弹窗 | 预览面板可变成独立浮动窗口；左上角 macOS 风格红 / 黄 / 绿按钮（关闭 / 最小化 / 最大化），拖动标题栏移动，8 个边角自由缩放，双击标题栏最大化 / 还原；关闭弹窗回到侧栏 |
| 终端 | 页面下方可展开终端，拖动调高、最大化 / 还原（78% 窗口高度）、最小化、清屏、重连、字号 9~22px；可横向拆分为 2 / 3 / 4 个窗格，分隔条可拖动调宽，每个窗格支持多标签页；12 套配色主题 + 自定义颜色 / 透明度；基于 node-pty，缺失时自动回退系统 `script` |
| 外观 | 深 / 浅色、10 套主题色、中英文字体、字重、字号、文件名按类型配色、目录层级配色、自定义背景图 + 毛玻璃、Bing 每日壁纸；全部设置保存在服务端，换浏览器保持一致；背景保留最近 6 张 |
| 窗口布局 | 设置 →「窗口布局」提供 7 套方案，可自定义目录树显隐、终端位置（底部/通栏/右侧）、预览位置（右侧/底部/隐藏）；弹窗磨砂透明度跟随系统设置，预设卡片 / 下拉框 / 自定义总结与弹窗保持同一透明度，展开的下拉菜单比系统高 10%；选中方案名称使用主题色；终端拆分方向在终端标题栏切换 |
| 移动端 | 响应式手机布局、抽屉目录、全屏预览、PWA 添加到主屏幕 |
| 安全 | 密码登录、HttpOnly + SameSite Cookie、失败限流（同 IP 连续 8 次失败锁 5 分钟）、改密码后其他设备立即失效、路径白名单、只读模式 |
| 运维 | 无数据库、systemd 用户级 / 系统级两种开机自启、健康检查接口、一键安装 / 卸载、Playwright 自动化测试 |

更细的功能和限制见 `README.md`。

---

## 2. 当前这台机器的状态（本次调试结论）

### 2.1 发现的问题

项目目录从 `/home/sunyaoyu/workspace/新项目` 移动到了 `/home/sunyaoyu/workspace/ai-project/FileDeck`，但 systemd 服务文件里仍然写着旧路径：

~~~ini
WorkingDirectory=/home/sunyaoyu/workspace/新项目
ExecStart=/home/sunyaoyu/.nvm/versions/node/v24.22.3/bin/node /home/sunyaoyu/workspace/新项目/server/index.mjs
~~~

旧目录已经不存在，所以服务启动失败或指向错误位置；同时旧的停止流程会等待 60 秒才被 SIGKILL（浏览器 keep-alive 连接和终端 WebSocket 让 `server.close()` 一直不返回）。

### 2.2 已做的修复

1. **重新生成 systemd 服务**，指向当前目录，并加上 `TimeoutStopSec=15`。
2. **修复优雅退出**：`SIGTERM` / `SIGINT` / `SIGHUP` 时主动关闭终端会话、WebSocket 和所有 HTTP 连接，避免停止服务卡 60 秒。
3. **修复只读默认值**：`config.json` 缺少 `readOnly` 字段时，不再被误判为只读。
4. **增强安装脚本**：支持 `--fast`、`--system`（系统级服务）、自动健康检查、清晰的状态 / 日志命令提示，并处理路径中的空格。
5. **重新构建前端**并跑完 173 项自动化检查（36 项浏览 / 预览、16 项写入、22 项文件操作、9 项 PDF 文字层 / 全屏 / 目录、14 项预览弹窗、12 项多选 / 打包下载、6 项压缩 / 解压、8 项空白右键菜单、22 项终端、11 项窗口布局、6 项键盘导航、11 项收藏夹），全部通过。
6. 清理 macOS 的 `.DS_Store` / `._*` 垃圾文件，避免拷贝到新机器时污染目录。

### 2.3 当前验证结果

~~~text
● filedeck.service - FileDeck web file browser (/home/sunyaoyu/workspace/ai-project/FileDeck)
     Loaded: loaded (.../filedeck.service; enabled; preset: enabled)
     Active: active (running)
   Main PID: ... (node .../server/index.mjs)
~~~

- `systemctl --user is-enabled filedeck` → `enabled`
- `loginctl show-user $USER -p Linger` → `Linger=yes`
- `curl http://127.0.0.1:8090/healthz` → `{"ok":true}`
- `curl http://172.20.135.2:8090/healthz` → `{"ok":true}`
- 监听 `0.0.0.0:8090`
- 停止服务耗时约 10ms，启动约 17ms（不再 60 秒超时）

### 2.4 以后移动目录 / 升级 Node 怎么办

systemd 里记录的是**绝对路径**。只要发生下面任一变化，就重新跑一次安装脚本：

- 移动 / 重命名项目目录；
- 换 Node 版本或换 Node 安装位置（nvm 切换版本）；
- 改端口（改完 `config.json` 也要重装，让健康检查用新端口）；
- 换机器。

~~~bash
bash scripts/install.sh --fast
~~~

---

## 3. 在另一台 Ubuntu / Kali ARM 上部署

### 3.1 前置条件清单

| 项目 | 要求 | 检查命令 | 不满足的后果 |
|---|---|---|---|
| 系统 | 64 位 Linux，带 systemd | `uname -m`、`systemctl --version` | 无法用 systemd 开机自启，只能前台 / nohup |
| 用户 | 有 sudo 权限的普通用户（Kali 可用 root，见 10.6） | `sudo -v` | 无法装依赖、写系统服务 |
| Node.js | **20.19+ 或 22.12+**，推荐 22 LTS | `node -v` | 服务无法启动 / 构建失败 |
| npm | 随 Node 一起安装 | `npm -v` | 无法装依赖 |
| 磁盘 | 项目 + 依赖约 300MB；上传 / 回收站另算 | `df -h` | 安装失败或上传失败 |
| 内存 | 512MB 可跑；Office 转换建议 1GB+ | `free -h` | 大文档转换可能 OOM |
| 网络 | 能访问 npm registry；局域网能访问 8090 | `curl -I https://registry.npmjs.org` | 依赖装不上 |
| 防火墙 | 放行 TCP 8090 | `sudo ufw status` | 本机能开、别的设备打不开 |
| 端口 | 8090 未被占用 | `ss -lntp \| grep 8090` | 启动报 EADDRINUSE |
| 编译工具 | `build-essential python3`（建议装） | `gcc --version` | node-pty 可能装不上，终端回退 script |
| 可选预览工具 | LibreOffice / ffmpeg / 7z / poppler | 见 3.4 | 对应格式预览降级 |

> **ARM 注意**：先确认是 `aarch64` 还是 `armv7l`。Node 官方和 NodeSource 都提供 arm64；32 位 armv7 支持有限，建议用 64 位系统。

### 3.2 安装 Node.js 20.19+ / 22.12+

#### 方式 A：nvm（推荐，不需要 sudo，版本好切换）

~~~bash
curl -o- https://raw.githubusercontent.com/nvm-sh/nvm/v0.40.1/install.sh | bash
source ~/.nvm/nvm.sh
nvm install 22
nvm alias default 22
node -v      # 应显示 v22.x
npm -v
~~~

nvm 的 Node 路径类似 `/home/用户名/.nvm/versions/node/v22.x.x/bin/node`。安装脚本会把**绝对路径**写进 systemd，所以之后切换 Node 版本要重跑 `bash scripts/install.sh --fast`。

#### 方式 B：NodeSource（系统级安装，适合服务器）

~~~bash
curl -fsSL https://deb.nodesource.com/setup_22.x | sudo -E bash -
sudo apt install -y nodejs
node -v
~~~

Kali 基于 Debian，如果 NodeSource 不认识 Kali 的 codename，用 nvm 更稳。Ubuntu 自带的 `apt install nodejs` 往往版本偏旧（18 或更低），不满足要求时不要用。

#### 方式 C：发行版自带包

只有在 `node -v` 已经 >= 20 时才可用。不要为了省事装 18。

### 3.3 安装编译工具（ARM 建议）

`node-pty` 是可选依赖，用来提供真正的伪终端。没有预编译包时 npm 会尝试从源码编译，需要：

~~~bash
sudo apt update
sudo apt install -y build-essential python3
~~~

即使编译失败也不影响主程序：`npm install` 会继续，终端会自动回退到系统的 `script` 命令（`util-linux` 自带）。可以手动检查：

~~~bash
cd /opt/filedeck
node -e "import('node-pty').then(()=>console.log('node-pty OK')).catch(e=>console.log('fallback:', e.message))"
~~~

### 3.3.1 安装包用户：手动启用 node-pty

发行包为了跨架构和体积没有内置 `node-pty`，所以默认终端使用 `script` 回退。回退模式普通命令可用，但 `btop` 会报 `Failed to get size of terminal!`，`vim` / `htop` / `tmux` 也可能排版异常或无法响应窗口缩放。

Debian / Ubuntu / Kali / Deepin：

~~~bash
sudo apt install -y build-essential python3
# 如果 npm 不存在：
# NodeSource 的 Node：sudo apt install -y nodejs
# 发行版自带 Node：sudo apt install -y npm
sudo bash /opt/filedeck/install-node-pty.sh
~~~

脚本默认使用 `NODEJS_ORG_MIRROR=https://npmmirror.com/mirrors/node`，避免 node-gyp 下载 Node 头文件超时；可覆盖。

Fedora / CentOS：

~~~bash
sudo dnf install -y gcc-c++ make python3 npm
sudo bash /opt/filedeck/install-node-pty.sh
~~~

Arch：

~~~bash
sudo pacman -S --needed base-devel python npm
sudo bash /opt/filedeck/install-node-pty.sh
~~~

脚本会处理 npm 12 默认阻止 `install/postinstall` 的问题：

~~~bash
cd /opt/filedeck
sudo npm install --no-save --omit=dev node-pty
sudo npm install-scripts approve node-pty
sudo npm rebuild node-pty --foreground-scripts
~~~

然后修复 `node_modules` 属主并重启服务。升级 Node.js 或重新安装发行包后，需要再次运行脚本。

检查是否生效：

~~~bash
cd /opt/filedeck
node -e "import('node-pty').then(()=>console.log('node-pty OK')).catch(e=>console.log('fallback:', e.message))"
~~~

浏览器里重新打开终端后，`stty size` 应返回真实行列数，`btop` 不再报错。

### 3.4 安装可选预览依赖

这些**不是启动必需**，缺失只会让对应格式降级：

| 命令 | 提供的能力 | 缺失后的表现 |
|---|---|---|
| `soffice`（LibreOffice） | PPT / 旧版 Office 转 PDF 预览 | 该格式提示未安装，仍可下载 |
| `ffmpeg` | 图片 / 视频缩略图 | 缩略图可能加载失败，原图 / 视频仍可看 |
| `7z`（p7zip-full） | 压缩包目录列表 | 压缩包只能下载，不能在线看条目 |
| `pdftoppm`（poppler-utils） | PDF 首页缩略图 | PDF 缩略图缺失，PDF 阅读器仍可用 |
| `fonts-noto-cjk` | 中文显示 | 中文可能变方框 / 字体难看 |
| `zip` | 多选 / 文件夹打包下载 | 单文件下载仍可用；打包下载返回 503 |

`zip` 只用于打包下载；软链接会按链接本身写入 ZIP，不会跟随到白名单外。

Debian / Ubuntu / Kali 一条命令：

~~~bash
sudo apt install -y libreoffice ffmpeg p7zip-full poppler-utils fonts-noto-cjk zip
~~~

LibreOffice 体积较大（几百 MB）。磁盘紧张可以只装 `libreoffice-core libreoffice-impress`，或干脆不装，PPT 预览会降级。

### 3.5 网络、IP 与防火墙

1. 查本机局域网 IP：

   ~~~bash
   hostname -I
   ip -4 addr show
   ~~~

2. 建议在路由器上给新机器做 **DHCP 静态绑定**，否则重启后 IP 变了，收藏的地址就失效。
3. 放行 8090：

   ~~~bash
   # ufw（Ubuntu 常见）
   sudo ufw allow 8090/tcp
   sudo ufw status

   # firewalld（部分发行版）
   sudo firewall-cmd --permanent --add-port=8090/tcp
   sudo firewall-cmd --reload
   ~~~

4. 只给本机用：把 `config.json` 的 `host` 改成 `127.0.0.1`；要给局域网 / 手机用，保持 `0.0.0.0`。
5. **不要直接把 8090 映射到公网**。外网访问用 Tailscale / WireGuard，或前置 Caddy / Nginx 做 HTTPS，见第 9 节。

### 3.6 拷贝项目到新机器

#### 需要拷贝什么

| 内容 | 是否必须 | 说明 |
|---|---|---|
| `server/ src/ scripts/ public/ docs/` | 必须 | 源码和脚本 |
| `package.json package-lock.json vite.config.ts tsconfig.json index.html` | 必须 | 构建配置 |
| `config.json` | 可选 | 想沿用密码 / roots / 端口就带上；不带则首次启动生成随机密码 |
| `data/` | 可选 | 背景图、回收站；想保留就带上 |
| `dist/` | 可选 | 带上有现成前端；不带就在新机器构建 |
| `node_modules/` | **不要带** | 平台相关，ARM 上必须重装 |
| `*.log`、`.DS_Store`、`._*` | 不要带 | 垃圾文件 |

#### 方式 A：tar + scp

在旧机器：

~~~bash
cd /home/sunyaoyu/workspace/ai-project
tar   --exclude='FileDeck/node_modules'   --exclude='FileDeck/dist'   --exclude='FileDeck/.git'   --exclude='FileDeck/*.log'   --exclude='FileDeck/.DS_Store'   --exclude='FileDeck/._*'   -czf /tmp/filedeck.tar.gz FileDeck
scp /tmp/filedeck.tar.gz 用户名@新机器IP:~/
~~~

新机器：

~~~bash
tar -xzf ~/filedeck.tar.gz -C ~/
cd ~/FileDeck
~~~

#### 方式 B：rsync（可断点续传）

~~~bash
rsync -av --progress   --exclude node_modules --exclude dist --exclude .git   --exclude '*.log' --exclude '.DS_Store' --exclude '._*'   /home/sunyaoyu/workspace/ai-project/FileDeck/   用户名@新机器IP:~/FileDeck/
~~~

#### 方式 C：U 盘 / 移动硬盘

直接复制整个目录，同样排除 `node_modules` 和 `dist`。

#### 权限

拷贝后确保目录归当前用户所有：

~~~bash
sudo chown -R $USER:$USER ~/FileDeck
chmod 600 ~/FileDeck/config.json   # 如果带过来了
~~~

### 3.7 一键安装

~~~bash
cd ~/FileDeck
bash scripts/install.sh
~~~

脚本按顺序做这些事：

1. 检查 Node 20.19+ / 22.12+ 和 npm；
2. 执行 `npm install`；
3. 执行 `npm run build`，生成 `dist/`；
4. 根据**当前绝对路径**生成 systemd 服务；
5. 默认注册**用户级服务** `~/.config/systemd/user/filedeck.service`，`enable` 并启动；
6. 尝试 `loginctl enable-linger $USER`，让服务开机、未登录也启动；
7. 等待 `/healthz` 通过，打印本机 / 局域网地址和密码；
8. 检查 `soffice / ffmpeg / 7z / pdftoppm`，缺失时给出 apt 提示。

常用参数：

| 命令 | 作用 |
|---|---|
| `sudo bash install.sh` | 系统级安装：复制预构建文件 + 生成配置 + 注册 systemd 系统服务 + 开机自启 |
| `sudo bash install.sh --port 9000 --lan --password '...'` | 非交互指定端口 / 局域网 / 密码 |
| `bash install.sh --user --prefix "$HOME/.local/share/filedeck"` | 无 root 用户级安装 + systemd 用户服务 |
| `sudo bash install.sh --system` | 显式系统级安装（非 root 会自动 sudo） |
| `bash install.sh --help` | 查看全部参数 |
| `--fast` | 兼容旧参数；发行包已预构建，无需重新构建 |

发行包不再需要 `npm install` / `npm run build`，也不要把整个 `node_modules` 放进安装包；运行时只内置 `ws` 和 `qrcode-terminal`。

### 3.8 安装后验证

~~~bash
# 1. 服务状态
systemctl --user status filedeck

# 2. 健康检查
curl http://127.0.0.1:8090/healthz
# 期望：{"ok":true}

# 3. 监听地址
ss -lntp | grep 8090
# 期望：0.0.0.0:8090 或 *:8090

# 4. 局域网地址
hostname -I
curl http://<上一步的IP>:8090/healthz

# 5. 浏览器打开
# http://<IP>:8090   → 登录页 → 输入 config.json 里的密码
~~~

如果服务没起来：

~~~bash
journalctl --user -u filedeck -n 50 --no-pager
~~~

系统级服务则把 `--user` 去掉，并加 `sudo`：

~~~bash
sudo systemctl status filedeck
sudo journalctl -u filedeck -n 50 --no-pager
~~~

### 3.9 两种开机自启模式

#### 模式一：用户级服务 + linger（默认，推荐桌面 / 普通服务器）

- 服务文件：`~/.config/systemd/user/filedeck.service`
- 开机自启条件：
  1. `systemctl --user enable filedeck`（脚本已做）
  2. `loginctl enable-linger $USER`（脚本已尝试；没有权限时要手动 sudo）
- 优点：不需要 root，服务以当前用户身份运行，访问家目录权限自然。
- 验证：

  ~~~bash
  systemctl --user is-enabled filedeck     # enabled
  loginctl show-user $USER -p Linger       # Linger=yes
  ~~~

- 如果 `systemctl --user` 报 **Failed to connect to bus**：

  ~~~bash
  export XDG_RUNTIME_DIR=/run/user/$(id -u)
  export DBUS_SESSION_BUS_ADDRESS=unix:path=/run/user/$(id -u)/bus
  ~~~

  仍不行，说明当前会话没有 systemd 用户实例。可以重新登录，或改用系统级服务。

#### 模式二：系统级服务（适合无桌面 / ARM 服务器 / Kali root）

~~~bash
cd ~/FileDeck
bash scripts/install.sh --system
~~~

- 服务文件：`/etc/systemd/system/filedeck.service`
- 以**执行安装的用户**身份运行（root 安装则 User=root），`WantedBy=multi-user.target`
- 开机由系统级 systemd 直接拉起，不依赖登录 / linger
- 常用命令：

  ~~~bash
  sudo systemctl status filedeck
  sudo systemctl restart filedeck
  sudo systemctl stop filedeck
  sudo journalctl -u filedeck -f
  ~~~

- 两种模式**不要同时启用**，否则会抢 8090 端口。脚本在 `--system` 时会尝试停掉用户级服务；反向切换时先执行 `bash scripts/uninstall.sh` 再重装。

#### 验证“真的能开机自启”

最可靠的办法是重启一次：

~~~bash
sudo reboot
# 重启后不登录，直接在另一台设备访问 http://<IP>:8090
~~~

不想重启，可以模拟：

~~~bash
systemctl --user stop filedeck
systemctl --user start filedeck
systemctl --user is-active filedeck
~~~

### 3.10 没有 systemd 的环境

~~~bash
cd ~/FileDeck
bash scripts/start.sh
~~~

前台运行，Ctrl+C 结束，不会开机自启。也可以：

~~~bash
nohup node server/index.mjs > ~/filedeck.log 2>&1 &
~~~

这种方式重启 / 注销后不会自动恢复，不建议长期使用。

---

## 4. 使用手册

### 4.1 登录与修改密码

1. 浏览器打开 `http://<IP>:8090`。
2. 输入 `config.json` 里的 `password`（当前机器是 `beijing2008`）。
3. 右上角齿轮 →「设置」→「修改密码」，输入当前密码 + 新密码两次。
4. 修改成功后，服务会轮换签名密钥，**其他设备上的登录态立即失效**，需要重新登录。
5. 密码也可以直接改 `config.json` 的 `password`，然后 `systemctl --user restart filedeck`。

> 连续输错 8 次，同一 IP 会被锁 5 分钟。这是正常的安全限流，不是服务坏了。

### 4.2 界面速览

| 区域 | 作用 |
|---|---|
| 顶栏 | 返回上级、前进 / 后退、面包屑 / 地址栏、搜索、视图切换、主题、设置、新建 / 上传 |
| 左侧目录树 | 懒加载常用目录，拖动边缘调宽，双击复位，可一键折叠；文件夹前的数字表示层级（`/` 为 0 级）；普通文件夹统一使用正文高亮色，当前文件夹及所有上级为橙红色（浅色）/ 森林绿（深色） |
| 系统设置 | 右侧设置面板使用磨砂背景，透明度跟随系统设置；浅色主题下设有最低不透明度，并加深选项名 / 描述文字；Monaco 回退提示跟随当前主题强调色 |
| 中间文件列表 | 列表 / 网格两种视图；点列头排序；右键或行尾「⋯」出菜单；行 / 卡片悬停、键盘选中行、右键菜单比系统不透明度高 5%，网格缩略图图标与系统一致；单个 / 多选 / 空白右键均可打开 Win11 风格属性卡片，卡片透明度跟随系统 |
| 右侧预览窗口 | 点击文件后出现；可拖动边缘调宽；右上角扩展按钮可变成独立浮动窗口；手机端自动全屏 |
| 底部终端 | 工具栏终端图标或 `Ctrl + 反引号` 打开；只在非只读模式可用 |
| 工具栏垃圾桶 | 回收站：查看原路径、删除时间、还原、永久删除、清空 |

### 4.3 文件操作

- **新建**：右上角「＋」→ 新建文件 / 新建文件夹 / 上传文件。
- **上传**：也可以把文件直接拖进窗口；有进度条；同名文件会二次确认覆盖。
- **多选**：列表 / 网格视图都有复选框；点表头复选框全选当前目录；`Ctrl/⌘ + 点击` 切换单项，`Shift + 点击` 选范围；在文件列表空白处按住鼠标拖拽可框选（按住 `Ctrl/⌘/Shift` 为追加选择）；状态栏显示已选数量。
- **下载**：单文件直接下载（支持 Range）；文件夹或多项选中后右键「下载文件夹（ZIP）」/「打包下载（ZIP）」，由服务端流式打包，需要系统安装 `zip`。
- **布局调整**：经典布局下可拖动目录树右边界、预览左边界、终端上边界；终端在右侧时可拖动其左边界调宽；预览在底部时可拖动其上边界调高。尺寸会写入 localStorage。
- **属性**：单个文件 / 文件夹、多个选中项、空白处当前目录都能右键打开属性；文件夹大小通过服务端递归统计子文件，不再显示目录 inode 的 4KB；单文件显示 Win11 风格类型 / 位置 / 真实大小 / 时间 / 权限 / 所有者 / inode；多选显示项目总数、文件与文件夹数量、合计真实大小、时间范围、权限 / 所有者汇总和项目列表。
- **空白处右键**：粘贴、新建文件 / 文件夹、刷新、排序方式、分组依据（类型 / 修改时间 / 大小）、查看（列表 / 网格 / 显示隐藏文件）、当前目录属性。
- **创建压缩文件**：多选后右键「创建压缩文件…」，输入自定义文件名（`.zip` 可省略），在当前目录生成 ZIP；创建后可用右键「重命名…」修改文件名。
- **解压**：选中 `.zip` / `.7z` / `.tar` 等压缩文件，右键「解压到…」，输入绝对目标目录（不存在会自动创建，默认用压缩包名建文件夹）；解压前会校验并拒绝 `../`、绝对路径和软链接条目。
- **复制 / 剪切 / 粘贴**：右键菜单，或 `Ctrl/⌘ + C / X / V`。粘贴到同名位置会自动改名成 `name (1)`，不会覆盖。
- **删除**：`Delete` 移到回收站；`Shift + Delete` 永久删除；文件夹会递归处理并二次确认。
- **回收站**：工具栏垃圾桶图标；可以还原到原路径（原位置有同名文件时自动改名），也可以单个永久删除或清空。
- **受保护目录**：`/`、`/etc`、`/home`、家目录本身、项目目录、`roots` 根目录等，拒绝删除 / 移出。
- **地址栏**：`Ctrl/⌘ + L` 或点面包屑末尾的铅笔，输入绝对路径跳转，支持 `~`。

### 4.4 预览

| 类型 | 说明 |
|---|---|
| 文本 / 代码 / 日志 | highlight.js 高亮，自动识别 UTF-8 / GB18030 / UTF-16；超过 512KB 截断 |
| Markdown | markdown-it + DOMPurify，相对图片自动改写，相对链接可点 |
| 图片 | 缩放、1:1、适应、旋转、Ctrl+滚轮缩放 |
| PDF | 内置 pdf.js 4.10 legacy：书签目录、文字查找、文字选中 / 复制、全屏、夜间模式、双页、连续滚动、适应宽度、缩放；工具栏使用系统磨砂透明度 |
| 视频 / 音频 | 原生播放器，Range 拖动 |
| Word / ODT / RTF | docx-preview 前端渲染；失败可一键转 PDF |
| Excel / CSV | SheetJS 多工作表，最多前 200 行 × 40 列 |
| PPT | 服务端 LibreOffice 转 PDF（首次慢，之后缓存） |
| 压缩包 | `7z l` 列条目，不解压落盘 |
| R Markdown | YAML 文档头 + R 代码块高亮 |
| Jupyter Notebook | Markdown / 代码 / 输出 / 表格 / 图片 / 报错；代码 cell 背景使用全局磨砂透明度 |
| 字体 | FontFace 加载 + 可调字号样例 |
| HTML | `sandbox` iframe（脚本禁用），可切源码 |
| 其他 | 文件信息、下载、十六进制 |

预览窗口右上角的「扩展」按钮会打开独立预览弹窗：

- 左上角三个 macOS 风格按钮：红色关闭弹窗、黄色最小化到右下角浮标、绿色最大化 / 还原；
- 右上角「还原」按钮：直接关闭弹窗回到侧栏；
- 右上角「复制路径」按钮：复制成功后窗口右上角提示「路径已复制」，约 1.8 秒后自动消失；
- 拖动标题栏移动窗口；
- 拖动 8 个边或角自由调整大小；
- 双击标题栏最大化 / 还原；
- 关闭弹窗后回到右侧预览栏，预览内容保持原状态。

### 4.5 终端

- 打开：工具栏终端图标，或 `Ctrl + 反引号`。
- 拖动上边缘调高（最大为窗口高度的 78%），支持最大化 / 还原（一键到手动拖动的最大高度）、最小化 / 恢复 / 隐藏 / 清屏 / 重连，字号 9~22px。
- 终端 WebSocket 每 20~25 秒发送一次心跳，服务端同时主动 ping，能显著减少浏览器后台或 NAT 空闲超时导致的断线。
- 标题栏「复制文本」会打开一个只读 textarea，包含当前终端缓冲区的纯文本；手机上可长按 / 拖动选择，也可全选或复制全部。
- 桌面端选中终端文字后 `Ctrl+C`（macOS `⌘C`）复制，`Ctrl+V`（macOS `⌘V`）粘贴；没有选区时 `Ctrl+C` 仍发送 SIGINT。
- 终端标签栏使用与文件窗口一致的玻璃透明度，活动标签使用与目录树一致的玻璃透明度；窗口拆分、字号选择按钮、下拉菜单以及「终端配色」弹窗都跟随系统磨砂透明度；配色方案整合在齿轮按钮打开的弹窗中；背景 / 选区透明度滑杆 100% 为完全透明、0% 为完全不透明；拖动窗口边缘时通过 requestAnimationFrame 合并更新，并合并 xterm 的重新 fit，减少卡顿。
- 「跟随应用」模式会自动匹配系统深色 / 浅色主题，使用内置高对比暗色 / 亮色终端配色；终端面板透明度与文件窗口完全一致（同一组 `--glass-rgb2` / `--glass-alpha2`），该模式锁定颜色和透明度自定义，切换到内置方案或「自定义」后才可调整。浅色主题下「终端配色」和「窗口布局」弹窗使用高对比深色文字；配色方案下拉菜单的不透明度始终比「终端配色」弹窗高 10%。
- 「终端配色」弹窗底部提供「恢复默认」和「设为默认」：设为默认会把当前配色方案（含自定义颜色）保存为下次启动的默认方案；恢复默认会载入已保存的默认方案。弹窗打开期间锁定背景页面滚动，滚轮只作用于弹窗和下拉菜单。
- 预览窗口的「文件信息」属性面板使用与终端标签页一致的磨砂背景。
- 标题栏的拆分数量下拉可选择 1 / 2 / 3 / 4 个窗格；旁边的方向按钮可在横向（左右）和纵向（上下）之间切换，切换时会按当前方向重新均分；窗格之间的分隔条可拖动调整宽度 / 高度，双击平均分配；每个窗格有自己的标签栏，点 `+` 新建标签、点标签 `×` 关闭；窗格多了以后可点右上角 `×` 关闭单个窗格。
- 标题栏的配色下拉框内置 12 套主题（Dracula、Nord、Tokyo Night、One Dark、Gruvbox、Solarized Dark/Light、Monokai、GitHub Dark/Light、Catppuccin Mocha、深海玻璃），旁边齿轮可自定义背景 / 前景 / 光标 / 选区 / ANSI 8 色，以及背景和选区透明度。
- 终端以**服务运行用户**身份执行；能拿到 shell 就等于拿到该用户的全部权限。
- `readOnly: true` 时终端会被禁用（WebSocket 直接 403）。
- 依赖 `node-pty`；缺失或编译失败会自动回退到系统 `script` 伪终端，功能基本一致，个别 TUI 程序可能有差异。

### 4.6 外观设置

右上角齿轮 →「设置」：

- **主题色**：Nature、Science、Cell、NEJM、JAMA、Lancet、NPG、极光蓝、森林绿、琥珀金；
- **字体**：英文 / 中文分开；英文含 Monaco、Menlo、Consolas 等，中文含系统 / 黑体 / 宋体 / 楷体 / 等宽；字重 400~700，字号 85%~130%；
- **文件名配色**：按文件类型着色，代码（黄绿）与网页（橙色）分开配色，PDF（红）与演示文稿（紫）色相拉开，失效链接为灰色；可逐项改，也可一键恢复默认；
- **目录层级颜色**：0~7 级各一种颜色，颜色按层级对 8 取模循环：8 级用回 0 级、9 级用 1 级，依次类推；
- **背景**：上传 PNG/JPEG/WebP/GIF/AVIF（≤ 8MB），透明度 0~100%，自动毛玻璃；也可以选「Bing 每日壁纸」，服务器缓存最近 6 天；自定义图和 Bing 图都会在设置里显示最近 6 张缩略图，可随时切换。；
- **密码**：修改登录密码。

主题、主题色、字体、字重、字号、文件名 / 层级配色、窗口布局、背景模式 / 透明度 / 最近背景全部保存在**服务端** `data/appearance.json` 和 `data/backgrounds/`，换浏览器或换设备后保持一致；localStorage 只作为加载前缓存。

### 4.7 手机 / iPad / PWA

- 手机浏览器直接访问 `http://<IP>:8090`，会自动切换为抽屉目录 + 全屏预览。
- iPhone / Android 可「添加到主屏幕」，`manifest.webmanifest` 已配置 standalone 模式。
- 手机和服务器要在同一局域网，或通过 Tailscale 等虚拟局域网。

### 4.8 快捷键

| 键 | 作用 |
|---|---|
| `↑` / `↓` | 上下移动光标 |
| `Enter` | 打开文件夹 / 预览文件 |
| `Delete` | 移到回收站 |
| `Shift + Delete` | 永久删除 |
| `Ctrl/⌘ + C / X / V` | 文件窗口：复制 / 剪切 / 粘贴文件或文件夹 |
| `Ctrl/⌘ + C` | 预览窗口：先选中文字，再复制选中内容（不会触发文件条目复制） |

> Windows / Linux 使用 `Ctrl`；macOS 使用 `⌘`。预览文字复制也可在选中后使用浏览器右键菜单的「复制」。
| `Ctrl/⌘ + L` | 打开地址栏输入路径 |
| `Ctrl + 反引号` | 显示 / 隐藏终端 |
| `Backspace` | 返回上级目录 |
| `Esc` | 关闭菜单 / 搜索 / 预览 / 地址栏 |
| `/` 或 `⌘K` | 聚焦搜索框（搜索框宽度贴合占位文字，文字居中，磨砂背景与终端标签一致） |
| PDF 内 `Ctrl/⌘ + F` | PDF 文字查找 |
| PDF 内 `←` / `→` | 上一页 / 下一页 |

---

## 5. 目录与文件说明

### 5.1 顶层结构

~~~text
FileDeck/
├── package.json            npm 依赖、脚本（dev / build / start / test / install-service）
├── package-lock.json       依赖锁定文件，部署时保留，保证版本一致
├── vite.config.ts          Vite 构建配置；dev 端口 5199，/api 代理到 8090
├── tsconfig.json           TypeScript 配置
├── index.html              前端入口 HTML（Vite 开发 / 构建模板）
├── README.md               项目说明、功能、API、已知限制
├── config.json             **运行配置**：端口、密码、roots、只读、上传上限（含密钥，权限 600）
├── .gitignore              git 忽略 node_modules / dist / config.json / data 等
├── server/                 Node 后端（生产环境唯一需要运行的进程）
├── src/                    React 前端源码
├── public/                 PWA 图标和 manifest，构建时原样复制到 dist/
├── scripts/                安装、卸载、启动、自动化测试脚本
├── docs/                   截图和本部署文档
├── data/                   运行时数据：回收站、背景图（不要随手删）
├── dist/                   前端构建产物，由 `npm run build` 生成，由 Node 直接托管
└── node_modules/           依赖，由 `npm install` 生成，不要跨平台拷贝
~~~

### 5.2 `server/` 后端

| 文件 | 作用 |
|---|---|
| `index.mjs` | 主程序：HTTP 服务、登录鉴权、Cookie 签名、静态文件、Range、文件列表 / 元信息、新建 / 删除 / 上传 / 复制 / 剪切、回收站、背景图、密码修改、搜索、WebSocket 终端、优雅退出 |
| `config.mjs` | 加载 / 生成 `config.json`；默认随机密码；`FILEDECK_*` 环境变量覆盖；缓存目录 `~/.cache/filedeck`；`data/` 目录初始化 |
| `paths.mjs` | 路径安全：`realpath` 解析 + `roots` 白名单，拒绝 `..`、越界软链接、相对路径 |
| `preview.mjs` | MIME 表、文件类型判定、UTF-8/GB18030/UTF-16 解码、二进制检测、目录列表、递归搜索、缩略图、Office→PDF、7z 列表 |

### 5.3 `src/` 前端

| 文件 / 目录 | 作用 |
|---|---|
| `main.tsx` | React 挂载入口；polyfill；读取主题 |
| `App.tsx` | 主状态机：登录、路由（`?path=` 深链）、键盘、上传、菜单、对话框、布局 |
| `api.ts` | 所有 `/api/*` 请求封装（含 XHR 上传进度） |
| `types.ts` | 前后端共享的 TypeScript 类型 |
| `utils.ts` | 路径拼接 / 拆分、格式化大小 / 时间等 |
| `theme.ts` | 主题色、文件类型配色、中英文字体、背景毛玻璃、localStorage |
| `styles.css` | 设计系统：CSS 变量、深浅色、毛玻璃、响应式 |
| `components/Sidebar.tsx` | 左侧目录树、层级标记、拖宽、折叠 |
| `components/FileList.tsx` | 列表 / 网格、排序、选择、右键菜单 |
| `components/PreviewPane.tsx` | 右侧预览容器、工具栏、信息面板 |
| `components/Login.tsx` | 登录页 |
| `components/SettingsPanel.tsx` | 设置面板：主题、字体、配色、背景、密码 |
| `components/TrashPanel.tsx` | 回收站面板 |
| `components/TerminalPanel.tsx` | xterm.js 终端、WebSocket、调整高度 |
| `components/Dialogs.tsx` | 新建 / 删除确认对话框 |
| `components/UploadToasts.tsx` | 上传进度浮层 |
| `components/SearchResults.tsx` | 递归搜索结果列表 |
| `components/Icons.tsx` | 内联 SVG 图标 |
| `preview/` | 各类型预览器：Text、Markdown、Rmd、Notebook、PdfViewer、Media、Office、Misc 等 |

### 5.4 `scripts/` 脚本

| 文件 | 作用 |
|---|---|
| `install.sh` | **一键安装 / 重新部署 / 开机自启**；支持 `--fast`、`--system` |
| `uninstall.sh` | 停止并移除用户级 + 系统级服务；**不删**项目、config.json、data/ |
| `start.sh` | 前台运行，调试用 |
| `smoke.mjs` | Playwright 冒烟测试：登录、列表、Markdown（大纲显示 / 跳转 / 调宽 / 透明度、文字复制）、CSV、图片、DOCX、代码、Rmd、Notebook、压缩包、PDF、网格、设置、隐藏文件、主题、信息面板、手机布局等 36 项 |
| `pdf-features.mjs` | PDF 专项测试：文字层存在、文字可选中、可复制到剪贴板、全屏进入 / 退出、目录透明度低10% / 调宽 / 隐藏，共 9 项 |
| `preview-window.mjs` | 预览弹窗测试：打开、拖动、8 向缩放、最大化 / 还原、最小化 / 浮标还原、复制路径提示、右上角还原、关闭，共 14 项 |
| `selection-zip.mjs` | 多选 / 打包下载测试：复选框、全选、Ctrl / Shift 选择、鼠标划选、ZIP 内容、单文件夹 ZIP、网格多选，共 12 项 |
| `archive-actions.mjs` | 压缩 / 解压测试：多选创建 ZIP、自定义文件名、重命名、解压到指定目录，共 6 项 |
| `bg-menu.mjs` | 空白右键菜单测试：多选复制 / 剪切 / 删除、新建子菜单、分组、网格切换、目录属性、右键菜单不透明度，共 8 项 |
| `terminal.mjs` | 终端测试：打开、跟随应用透明度、拆分、拖动调宽、标签页、方向切换均分、最大化、还原、关闭窗格、跟随应用锁定、磨砂弹窗与下拉、主题切换、配色下拉滚轮、自定义配色、设为默认、文本复制、Ctrl+C 复制、Ctrl+V 粘贴，共 22 项 |
| `favorites.mjs` | 收藏夹测试：添加路径和标签、序号、相邻颜色、拖动高度、持久化、点击跳转、右键编辑 / 复制路径 / 删除，共 11 项 |
| `layout.mjs` | 窗口布局测试：布局弹窗、内容透明度与系统一致、选中方案名称主题色、下拉菜单透明度与系统一致、终端/预览互换、右侧终端调宽、底部预览调高、拆分方向、层级颜色循环、自定义布局，共 11 项 |
| `keyboard.mjs` | 键盘导航测试：分组排序、文件悬停 / 选中不透明度、上下键按可见顺序选择、无 JS 报错，共 6 项 |
| `write-ui.mjs` | 写入链路测试：新建 / 上传 / 删除 / 配色 / 字体 / 背景，共 16 项 |
| `features3.mjs` | 文件操作测试：复制 / 剪切 / 粘贴 / 回收站 / 地址栏 / 侧栏 / 层级配色，共 22 项 |
| `pdfv4.mjs` | 针对某个具体 PDF 的一次性调试脚本（路径写死），**部署不需要** |

### 5.5 `data/` 与外部生成文件

| 路径 | 内容 | 能不能删 |
|---|---|---|
| `data/trash/<id>/item` + `meta.json` | 回收站文件本体和原路径 / 删除时间 | 删了就永久丢失回收站内容 |
| `data/background.bin` / `background.json` | 当前自定义背景兼容文件 | 可在设置里删除 |
| `data/backgrounds/` | 最近 6 张自定义背景图及索引 | 删掉后最近自定义记录清空 |
| `data/appearance.json` | 全部系统设置、背景模式 / 透明度 / 选中背景 | 删掉后需要重新选择设置 |
| `~/.cache/filedeck/bing-YYYYMMDD.jpg` / `bing.json` | Bing 每日壁纸缓存和元信息 | 可删，之后会重新下载；断网时会回退到最近一张 |
| `~/.cache/filedeck/` | Office 转 PDF、缩略图缓存、LibreOffice 配置 | 可以删，会自动重建；删后首次预览变慢 |
| `~/.config/systemd/user/filedeck.service` | 用户级服务定义 | 由 `install.sh` 重建 |
| `/etc/systemd/system/filedeck.service` | 系统级服务定义（如果装过） | 由 `uninstall.sh` 删除 |

### 5.6 哪些必须保留、哪些可以重建

**必须保留**：

- `config.json`（密码、secret、roots、端口；丢了会生成新密码）
- `data/`（回收站、背景图）
- 源码：`server/ src/ scripts/ package.json package-lock.json vite.config.ts tsconfig.json index.html public/`

**可以重建 / 删除**：

- `node_modules/`（`npm install`）
- `dist/`（`npm run build`）
- `~/.cache/filedeck/`
- `*.log`、`.DS_Store`、`._*`

---

## 6. 配置说明

`config.json` 首次启动自动生成，权限 `600`：

~~~json
{
  "host": "0.0.0.0",
  "port": 8090,
  "roots": ["/"],
  "password": "beijing2008",
  "secret": "……",
  "readOnly": false,
  "appName": "FileDeck",
  "maxUploadMB": 2048
}
~~~

| 字段 | 说明 | 建议 |
|---|---|---|
| `host` | 监听地址 | 局域网 / 手机访问用 `0.0.0.0`；只给本机用 `127.0.0.1` |
| `port` | 端口 | 默认 8090；小于 1024 的端口需要 root / CAP_NET_BIND_SERVICE |
| `roots` | 允许浏览和写入的根目录白名单 | 默认整台 `/`。共享网络建议收窄，如 `["/home/用户名", "/mnt/data"]` |
| `password` | 登录密码（明文存储） | 不要用弱口令；可在网页修改 |
| `secret` | Cookie HMAC 签名密钥 | 不要泄露；改密码时会自动轮换 |
| `readOnly` | 只读模式 | `true` 时隐藏所有写入口，服务端拒绝写操作，并禁用终端 |
| `appName` | 页面显示的应用名 | 可改 |
| `maxUploadMB` | 单文件上传上限（MB） | 默认 2048；按磁盘和内存调整 |

修改后重启：

~~~bash
systemctl --user restart filedeck
# 或 sudo systemctl restart filedeck
~~~

### 6.1 收窄访问范围示例

只允许家目录和一块数据盘：

~~~json
"roots": ["/home/sunyaoyu", "/mnt/data"]
~~~

所有路径都会做 `realpath` 校验；`..` 和指向白名单外的软链接都会被拒绝。`roots` 本身受保护，不能删除 / 移出。

### 6.2 只读模式

~~~json
"readOnly": true
~~~

效果：

- 新建 / 上传 / 删除 / 复制 / 剪切 / 回收站等入口隐藏；
- 服务端对所有写接口返回 403；
- 终端 WebSocket 拒绝连接。

适合临时把机器借给别人看文件，或公网前置了只读镜像。

### 6.3 环境变量覆盖

| 变量 | 作用 |
|---|---|
| `FILEDECK_CONFIG` | 指定另一个 config.json 路径 |
| `FILEDECK_PORT` | 覆盖端口（优先级高于 config.json） |
| `FILEDECK_HOST` | 覆盖监听地址 |
| `FILEDECK_DATA` | 覆盖 data 目录 |
| `FILEDECK_CACHE` | 覆盖缓存目录 |

systemd 里加环境变量可以在 unit 的 `[Service]` 段加 `Environment=FILEDECK_PORT=9000`，然后 `daemon-reload` + `restart`。

---

## 7. 日常运维

### 7.1 常用命令

~~~bash
# 状态 / 启停 / 重启
systemctl --user status filedeck
systemctl --user start filedeck
systemctl --user stop filedeck
systemctl --user restart filedeck
systemctl --user enable filedeck
systemctl --user disable filedeck

# 日志
journalctl --user -u filedeck -f
journalctl --user -u filedeck --since "1 hour ago"

# 健康检查
curl -s http://127.0.0.1:8090/healthz

# 端口占用
ss -lntp | grep 8090
~~~

系统级服务把 `--user` 换成 `sudo`：

~~~bash
sudo systemctl status filedeck
sudo journalctl -u filedeck -f
~~~

### 7.2 更新代码

~~~bash
cd ~/FileDeck

# 1. 备份配置和数据（重要）
tar -czf ~/filedeck-backup-$(date +%F).tar.gz config.json data/

# 2. 覆盖源码（rsync / git pull / 解压新版本）
#    注意不要覆盖 config.json 和 data/

# 3. 重装依赖 + 构建 + 重启
bash scripts/install.sh

# 4. 验证
curl -s http://127.0.0.1:8090/healthz
~~~

只改了前端源码 / 样式：`npm run build && systemctl --user restart filedeck` 即可。

### 7.3 备份与恢复

需要备份的只有：

~~~text
config.json     密码、secret、roots、端口
data/           回收站、背景图
（可选）源码 / dist
~~~

~~~bash
tar -czf ~/filedeck-backup.tar.gz -C ~/FileDeck config.json data
~~~

恢复：

~~~bash
systemctl --user stop filedeck
tar -xzf ~/filedeck-backup.tar.gz -C ~/FileDeck
systemctl --user start filedeck
~~~

> 回收站不是备份。清空或永久删除后不可恢复，重要数据请单独备份。

### 7.4 移动目录 / 换端口 / 换 IP / 升级 Node

| 变化 | 操作 |
|---|---|
| 移动 / 重命名项目目录 | 停服务 → 移动 → `bash scripts/install.sh --fast` |
| 换端口 | 改 `config.json` 的 `port` → `bash scripts/install.sh --fast` → 防火墙放行新端口 |
| 换 IP / 换网卡 | 不需要改配置（监听 0.0.0.0）；更新收藏地址 / DHCP 绑定即可 |
| 升级 / 切换 Node | 用 nvm 装新版本 → `bash scripts/install.sh --fast`（脚本会写入新的绝对路径） |
| 换机器 | 按第 3 节完整部署；带上 `config.json` 和 `data/` 可保留密码 / 背景 / 回收站 |

**移动目录后忘记重装**是最常见的故障：服务文件里是旧绝对路径，`systemctl status` 会显示 `WorkingDirectory` 不存在或 `status=203/EXEC`。重跑 `--fast` 即可。

### 7.5 日志与排查入口

- 服务日志：`journalctl --user -u filedeck -f`
- 健康检查：`curl http://127.0.0.1:8090/healthz`
- 端口：`ss -lntp | grep 8090`
- 服务文件：`systemctl --user cat filedeck`
- 配置：`cat config.json`（注意不要泄露密码）
- 浏览器控制台：F12 → Console / Network

---

## 8. 故障排查

### 8.1 速查表

| 现象 | 常见原因 | 处理 |
|---|---|---|
| 本机能开，别的设备打不开 | 防火墙 / 监听 `127.0.0.1` / 不同网段 / IP 变了 | `ss -lntp` 看是否 `0.0.0.0:8090`；`sudo ufw allow 8090/tcp`；`hostname -I` 确认 IP |
| `systemctl --user` 报 Failed to connect to bus | 当前 shell 没有用户 systemd 会话 | 设置 `XDG_RUNTIME_DIR` / `DBUS_SESSION_BUS_ADDRESS`；或改用 `--system` |
| 服务启动即失败，日志说目录不存在 | 项目移动过，unit 还是旧路径 | `bash scripts/install.sh --fast` |
| 启动报 `EADDRINUSE` | 8090 被别的进程占用 | `ss -lntp \| grep 8090`，停掉占用者或改端口 |
| 页面 403「不在允许浏览的范围内」 | `roots` 白名单不包含该路径 / 软链接指向外面 | 改 `roots` 或访问白名单内路径 |
| 登录一直提示密码错误 | 密码不是文档里的旧值 / 改过密码 / 大小写 | 看 `config.json` 的 `password`；或直接改配置后重启 |
| 登录提示尝试过于频繁 | 同 IP 连续失败 8 次，锁 5 分钟 | 等 5 分钟，或重启服务清空内存计数 |
| Office / PPT 预览报 503 | 没装 LibreOffice | `sudo apt install libreoffice` |
| 压缩包看不了条目 | 没装 7z | `sudo apt install p7zip-full` |
| 多选打包下载失败 / 503 | 没装 `zip` | `sudo apt install zip`，然后重启服务 |
| 图片 / 视频没有缩略图 | 没装 ffmpeg | `sudo apt install ffmpeg` |
| PDF 缩略图没有 | 没装 poppler-utils | `sudo apt install poppler-utils` |
| PDF 文字不能选中 / 复制 | 旧版只渲染 canvas；或 PDF 本身是扫描件（没有文字层） | 刷新页面使用新版（已叠加文字层）；扫描件需要先 OCR |
| 中文显示方框 | 缺中文字体 | `sudo apt install fonts-noto-cjk` |
| 终端打不开 / 报错 | node-pty 不可用且没有 `script` | `sudo apt install util-linux`；或 `apt install build-essential python3` 后重装依赖 |
| 上传大文件失败 | 超过 `maxUploadMB` / 磁盘满 / 反向代理限制 | 调大配置；`df -h`；检查 Nginx `client_max_body_size` |
| 服务反复重启 | 端口冲突 / 配置 JSON 语法错 / 权限不足 | 看 `journalctl`；`node -e "require('./config.json')"` 验 JSON |
| 改完配置没生效 | 没重启 | `systemctl --user restart filedeck` |
| 手机 PDF 显示异常 | 移动端浏览器 PDF 行为差异 | 用桌面浏览器，或下载后用系统阅读器 |
| 页面样式错乱 / 白屏 | 前端没构建 / 缓存旧资源 | `npm run build` 后强制刷新（Ctrl+Shift+R） |

### 8.2 服务完全起不来，按顺序查

~~~bash
# 1. 服务状态和最近日志
systemctl --user status filedeck -l
journalctl --user -u filedeck -n 80 --no-pager

# 2. unit 里路径对不对
systemctl --user cat filedeck
ls -l /home/你的用户名/.../server/index.mjs

# 3. 手动前台跑，看真实报错
cd ~/FileDeck
node server/index.mjs

# 4. 端口是否被占
ss -lntp | grep 8090

# 5. 配置 JSON 是否合法
node -e "console.log(require('./config.json'))"
~~~

手动能跑、systemd 不能跑，通常是 **路径 / Node 绝对路径 / 环境变量** 三者之一。重跑 `bash scripts/install.sh --fast` 基本能解决。

### 8.3 停止服务卡住 / 超时

旧版本会等 60 秒然后 SIGKILL。现在已修复：

- 服务收到 SIGTERM 会关闭终端会话、WebSocket、所有 HTTP 连接；
- unit 增加 `TimeoutStopSec=15`；
- 正常情况下停止在 1 秒内完成。

如果仍然卡住，检查是否有自定义脚本占着子进程：

~~~bash
systemctl --user status filedeck
ps -ef | grep -E 'server/index.mjs|node-pty|script -qfc'
~~~

必要时 `systemctl --user kill -s KILL filedeck`。

### 8.4 端口被占用

~~~bash
ss -lntp | grep 8090
# 或
sudo lsof -i :8090
~~~

处理：

- 停掉占用进程；
- 或改 `config.json` 的 `port`（如 8091），重跑 `install.sh --fast`，防火墙放行新端口。

### 8.5 局域网打不开

按这个顺序排查：

1. 服务是否在跑：`systemctl --user status filedeck`
2. 是否监听所有网卡：`ss -lntp | grep 8090` 应为 `0.0.0.0:8090`；
3. 本机 curl：`curl http://127.0.0.1:8090/healthz`；
4. 用本机局域网 IP curl：`curl http://172.20.135.2:8090/healthz`；
5. 另一台设备 ping 服务器 IP；
6. 防火墙：`sudo ufw status` / `sudo firewall-cmd --list-ports`；
7. 是否连了不同的 Wi-Fi / VPN / 子网；
8. 路由器是否开了 AP 隔离。

### 8.6 权限问题

- 服务以**运行用户**身份读写文件。访问 `/root`、其他用户家目录、需要 sudo 的目录会 403 / EACCES，这是正常的。
- 想管更多目录：把 `roots` 加上对应路径，并确保运行用户有读 / 写权限。
- 不建议用 root 跑整个服务；确实需要（如 Kali root），用 `--system` 并接受风险。

---

## 9. 安全建议

FileDeck 的本质是**把整台机器的读写权限 + shell 暴露在网络上**，请至少做到：

1. **不要直接把 8090 映射到公网**。外网访问用 Tailscale / WireGuard，或前置 Caddy / Nginx 做 HTTPS + 认证。
2. **改掉默认密码**，不要用 `beijing2008` 这种弱口令。
3. **收窄 `roots`**：只暴露真正需要的目录，例如 `["/home/用户名/share", "/mnt/data"]`。
4. **不需要写入时开 `readOnly: true`**：同时禁用终端和所有写接口。
5. **终端风险最高**：拿到密码的人等于拿到服务用户的 shell。共享网络下不用时关闭终端入口，或用只读模式。
6. 回收站不是备份；重要数据单独备份。
7. 登录有失败限流，但不要依赖它当防火墙。
8. Cookie 是 HttpOnly + SameSite=Lax，没有 Secure 标志（因为默认 HTTP）。上 HTTPS 后建议在反向代理层加 HSTS。
9. `config.json` 含明文密码和签名密钥，权限保持 `600`，不要提交到 git / 发给别人。
10. 服务启动日志会打印密码（方便首次部署），如果日志会被他人看到，部署后改密码。

### 9.1 反向代理示例（Caddy）

~~~caddyfile
files.example.com {
    reverse_proxy 127.0.0.1:8090
}
~~~

Caddy 会自动申请 HTTPS 证书；再把 `config.json` 的 `host` 改成 `127.0.0.1`，只让本机反代访问。

---

## 10. Ubuntu / Kali ARM 专项

### 10.1 确认架构

~~~bash
uname -m
# aarch64 → 64 位 ARM，正常
# armv7l  → 32 位 ARM，Node 支持有限，建议换 64 位系统
dpkg --print-architecture
# arm64
~~~

### 10.2 Node.js

- NodeSource 的 `setup_22.x` 支持 arm64；
- nvm 会下载 arm64 官方二进制；
- 不要用 32 位 armhf 的旧 Node 包。

验证：

~~~bash
node -p "process.arch"   # arm64
node -v                  # >= 20
~~~

### 10.3 node-pty 与终端

ARM 上如果没有预编译包，会从源码编译：

~~~bash
sudo apt install -y build-essential python3
cd ~/FileDeck
npm install
node -e "import('node-pty').then(()=>console.log('OK')).catch(e=>console.log('fallback:', e.message))"
~~~

失败也不影响主程序，终端会回退到 `script -qfc`。确认 `script` 存在：

~~~bash
command -v script
~~~

### 10.4 LibreOffice / ffmpeg / 7z / 字体

这些在 Ubuntu / Kali 的 arm64 源里都有：

~~~bash
sudo apt install -y libreoffice ffmpeg p7zip-full poppler-utils fonts-noto-cjk zip
~~~

树莓派等低内存设备：LibreOffice 首次转换较慢，建议 `--headless` 已由程序处理；内存 < 1GB 时大 PPT 可能失败，可考虑不装 LibreOffice，PPT 直接下载。

### 10.5 字体

- **Monaco 是 macOS 自带字体**，Linux 一般没有；选择 Monaco 会自动回退到 Menlo / Consolas / DejaVu Sans Mono。
- 想要更好看的中文，装 `fonts-noto-cjk`；想用宋体 / 楷体，装 `fonts-arphic-uming` 等。
- 浏览器端字体依赖**客户端**系统，不是服务器；服务器字体只影响 LibreOffice 转 PDF 的效果。

### 10.6 Kali 以 root 运行

Kali ARM 默认可能就是 root。可以直接：

~~~bash
cd /root/FileDeck
bash scripts/install.sh --system
~~~

- 服务以 root 运行，能访问整台机器；
- 风险更高，务必改强密码、收窄 `roots`、不要暴露公网；
- 不建议把 root 的 shell 通过终端暴露给多人。

如果 Kali 有普通用户 `kali`，推荐用 `kali` 运行 `bash scripts/install.sh`（用户级 + linger）。

### 10.7 性能与存储

- Node 服务本身很轻（当前机器约 20MB 内存）；
- 主要开销在 LibreOffice 转换和 ffmpeg 缩略图；
- 缓存目录 `~/.cache/filedeck` 会随预览增多而变大，可定期清理；
- 回收站 `data/trash` 也占磁盘，定期清空。

---

## 11. 卸载

~~~bash
cd ~/FileDeck

# 交互选择：保留或彻底删除
bash scripts/uninstall.sh

# 保留安装目录、config.json、data/
bash scripts/uninstall.sh --keep

# 彻底删除安装目录、config.json、data/、Bing 缓存和安装记录
bash scripts/uninstall.sh --purge --yes
~~~

卸载时会：

- 停止并移除用户级 / 系统级 `filedeck.service`；
- 删除 `/usr/local/bin/filedeck` 或 `~/.local/bin/filedeck`；
- 删除 `/etc/filedeck/install.env` 或 `~/.config/filedeck/install.env` 安装记录；
- 默认**保留**安装目录、`config.json`、`data/`；
- 选择彻底删除时，额外删除安装目录、配置、背景 / 回收站 / 设置数据和 `~/.cache/filedeck` 中的 Bing 缓存。

彻底删除不会碰 `/home` 下用户自己的文件；只删除 FileDeck 的安装目录和数据。

---

## 12. 附录

### 12.1 API 一览

| 方法 | 路径 | 说明 |
|---|---|---|
| POST | `/api/login` | `{password}` → 种 Cookie |
| GET | `/api/session` | 登录状态 |
| GET | `/api/list?path=` | 目录列表 |
| GET | `/api/meta?path=` | 元信息 |
| GET | `/api/usage?path=` | 递归统计文件夹真实大小、文件数和子文件夹数 |
| GET/POST/DELETE | `/api/favorites` | 收藏夹列表 / 添加 / 删除 |
| GET | `/api/text?path=` | 文本（自动编码，最大 512KB） |
| GET | `/api/file?path=&download=1` | 原始字节，支持 Range |
| GET | `/raw/<绝对路径>` | 同上，用于 HTML 相对资源 |
| GET | `/api/thumb?path=&w=` | 图片 / 视频 / PDF 缩略图 |
| GET | `/api/convert?path=` | Office → PDF（缓存） |
| GET | `/api/archive?path=` | 压缩包条目 |
| GET | `/api/search?path=&q=` | 按文件名递归搜索 |
| POST | `/api/create` | `{path,type:'file' 或 'dir',content?}` |
| POST | `/api/delete` | `{path}` 永久删除 |
| POST | `/api/transfer` | `{source,targetDir,mode:'copy' 或 'cut'}` |
| POST | `/api/compress` | `{paths, name}` 创建 ZIP |
| POST | `/api/rename` | `{path, name}` 重命名 |
| POST | `/api/extract` | `{path, targetDir}` 解压到指定目录 |
| GET/POST | `/api/trash` | 列出 / 移入回收站 |
| POST | `/api/trash/restore` | `{id}` 还原 |
| POST | `/api/trash/purge` | `{id}` 或 `{all:true}` |
| WS | `/term` | 鉴权后的终端 |
| POST | `/api/upload?path=&name=&overwrite=1` | 原始字节流式上传 |
| POST | `/api/download-zip` | `paths` 数组，流式打包 ZIP（文件夹递归） |
| POST | `/api/password` | `{current,next}` |
| GET/POST/DELETE | `/api/background` | 当前自定义背景 |
| `/api/background/history` | 最近 6 张自定义 / Bing 背景 |
| `/api/background/select` | 切换最近背景 |
| `/api/background/image?id=` | 指定自定义背景图 |
| GET/POST | `/api/appearance` | 背景模式 / 透明度（服务端保存，跨浏览器共享） |
| GET | `/api/bing` | Bing 每日壁纸元信息 |
| GET | `/api/bing/image` | Bing 每日壁纸图片（缓存） |
| GET | `/healthz` | 健康检查（无需登录） |

### 12.2 自动化测试

需要本机有 Chrome / Chromium（脚本默认用 `/usr/bin/google-chrome`，或 Playwright 缓存的 chromium），并先启动服务：

~~~bash
cd ~/FileDeck
npm run typecheck    # TypeScript 类型检查
npm run test:ui      # 36 项：登录 / 浏览 / 各类预览 / Markdown 大纲与调宽 / 文字复制 / 设置 / 手机布局
npm run test:write   # 16 项：新建 / 上传 / 删除 / 配色 / 字体 / 背景
npm run test:files   # 22 项：复制 / 剪切 / 粘贴 / 回收站 / 地址栏 / 侧栏 / 层级
npm run test:pdf     # 9 项：PDF 文字层 / 选中 / 复制 / 全屏 / 目录透明度 / 调宽 / 隐藏
npm run test:window  # 14 项：预览弹窗打开 / 拖动 / 缩放 / 最大化 / 最小化 / 复制提示 / 还原 / 关闭
npm run test:select  # 12 项：多选 / 全选 / 范围选择 / 鼠标划选 / ZIP 打包内容 / 网格多选
npm run test:archive # 6 项：创建 ZIP / 自定义文件名 / 重命名 / 解压到指定目录
npm run test:bgmenu  # 8 项：空白右键菜单 / 新建 / 分组 / 网格 / 属性 / 菜单不透明度
npm run test:terminal # 22 项：终端拆分 / 跟随应用透明度 / 跟随应用锁定 / 磨砂弹窗与下拉 / 主题 / 下拉滚轮 / 自定义配色 / 设为默认 / 文本复制 / Ctrl+C 复制 / Ctrl+V 粘贴
npm run test:layout   # 11 项：窗口布局 / 内容透明度 / 选中主题色 / 下拉菜单透明度 / 互换 / 终端调宽 / 预览调高 / 拆分方向 / 层级循环 / 自定义
npm run test:keyboard # 6 项：分组排序后的上下键导航 / 悬停和选中不透明度
npm run test:favorites # 11 项：收藏夹添加 / 编辑 / 复制路径 / 跳转 / 删除 / 颜色 / 拖动
~~~

测试会使用 `/tmp/fd-samples`、`/tmp/fd-f3` 等临时目录，不会动你的真实文件（回收站测试除外，用的是临时目录）。

### 12.3 常用命令速查

~~~bash
# 进入项目
cd ~/FileDeck

# 开发（前端热更新 + 后端 API）
npm run dev                 # http://127.0.0.1:5199，/api 代理到 8090
node server/index.mjs       # 另一个终端：生产 API + 静态文件 8090

# 构建 / 运行
npm run build
npm run start               # = node server/index.mjs

# 安装 / 重装服务
bash scripts/install.sh
bash scripts/install.sh --fast
bash scripts/install.sh --system

# 状态 / 日志
systemctl --user status filedeck
journalctl --user -u filedeck -f
curl -s http://127.0.0.1:8090/healthz

# 卸载
bash scripts/uninstall.sh
~~~

### 12.4 部署检查清单（新机器）

- [ ] `uname -m` 确认架构；
- [ ] `node -v` >= 20，`npm -v` 可用；
- [ ] 项目目录属主是运行用户；
- [ ] `config.json` 密码已改强，`roots` 已按需收窄；
- [ ] `bash scripts/install.sh` 成功，最后打印「健康检查通过」；
- [ ] `systemctl --user is-enabled filedeck` 为 `enabled`；
- [ ] `loginctl show-user $USER -p Linger` 为 `Linger=yes`（或已用 `--system`）；
- [ ] `ss -lntp` 显示 `0.0.0.0:8090`；
- [ ] 另一台设备能打开 `http://<IP>:8090` 并登录；
- [ ] 可选：LibreOffice / ffmpeg / 7z / poppler / 中文字体已装；
- [ ] 可选：防火墙只放行需要的网段；
- [ ] 重启一次，未登录状态下再访问一次，确认开机自启真的生效；
- [ ] 已备份 `config.json` 和 `data/`。
