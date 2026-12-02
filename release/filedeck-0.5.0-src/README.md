# FileDeck

> 在 Linux 上跑一个极简的网页文件站：浏览器打开一个地址，就能浏览整台机器、预览常见格式，还能新建、上传、复制、剪切、回收站还原和永久删除。手机、iPad、别的电脑都能用。支持 Ubuntu / Debian / Kali ARM / Deepin / Fedora / CentOS Stream / Arch，x86_64、ARM64 与 ARMv7。

灵感来自美团 Tabbit 浏览器的「本地文件预览」插件，以及 [FileBrowser Quantum](https://github.com/gtsteffaniak/filebrowser)、[Filestash](https://github.com/mickael-kerjean/filestash)。

![文件列表](docs/screenshots/02-list.png)

## 安装包 / 新机器部署（推荐）

项目可以打包成不依赖开发环境的安装包，在 Ubuntu、Debian、Kali ARM、Deepin、Fedora、CentOS/RHEL、Arch 等常见 systemd 发行版上安装。

### 1. 生成安装包

```bash
npm run package
```

输出：

```text
release/filedeck-0.5.0-linux-any.tar.gz
release/filedeck-0.5.0-linux-any.tar.gz.sha256
release/filedeck-0.5.0-src.tar.gz
release/filedeck-0.5.0-src.tar.gz.sha256
```

安装包约 2MB，包含：

- 构建好的前端 `dist/`；
- Node 服务端；
- 运行时必需的 `ws`、`qrcode-terminal`；
- 安装 / 卸载 / 管理脚本；
- README、部署文档和压缩后的文档截图（长边 960px）。

不包含开发依赖、测试和 `node_modules` 全量目录。Node.js 和可选预览组件在安装时按需在线安装。

同时生成 `filedeck-0.5.0-src.tar.gz` 源码包，包含 `src/`、`server/`、`scripts/`、`docs/`、`package.json`、`package-lock.json` 和构建配置，不包含 `node_modules`、`dist/`、`data/`、`config.json`。

### 2. 源码包

```bash
tar -xzf filedeck-0.5.0-src.tar.gz
cd filedeck-0.5.0-src
npm ci
npm run build
npm run test:ui
# 开发：npm run dev
# 生产：npm start
# 或交给安装器：sudo bash scripts/install.sh
```

### 3. 安装

```bash
tar -xzf filedeck-0.5.0-linux-any.tar.gz
cd filedeck-0.5.0
sudo bash install.sh
```

安装过程会询问：

- 网页端口，默认 `8090`；
- 是否允许局域网访问；
- 登录密码，默认 `beijing2008`。

默认安装到 `/opt/filedeck`，配置写入 `/opt/filedeck/config.json`，并注册系统级 systemd 服务，开机自启。

非交互安装：

```bash
sudo bash install.sh --port 9000 --lan --password 'beijing2008' --non-interactive
```

不需要 root 的用户级安装：

```bash
bash install.sh --user --prefix "$HOME/.local/share/filedeck"
```

用户级安装会注册 systemd 用户服务并尝试开启 linger；如果失败，安装结束时会给出 `sudo loginctl enable-linger` 提示。

### 4. 安装后管理

安装完成后会打印端口、密码、访问地址、配置文件、服务状态命令和日志命令。之后统一使用：

```bash
filedeck info          # 查看端口、密码、访问地址
filedeck help          # 查看全部命令
filedeck status        # 服务状态
filedeck start/stop/restart
filedeck enable        # 开机自启
filedeck disable       # 取消开机自启
filedeck logs          # 跟踪日志
filedeck set-port 9000 # 改端口并重启
filedeck set-password  # 交互修改密码
filedeck set-lan on    # 开放局域网
filedeck set-lan off   # 仅本机
filedeck edit          # 编辑 config.json
filedeck uninstall     # 交互选择：保留或彻底删除安装目录 / config.json / data/
filedeck uninstall --keep   # 保留安装目录、config.json、data/
filedeck uninstall --purge --yes  # 彻底删除（非交互）
```

### 5. 说明

- 安装器会优先使用系统已有的合格 Node.js；没有时尝试发行版包管理器，仍不满足则下载官方 Node.js 22.12.0（ARMv7 使用 20.19.0）；
- 服务运行用户是执行 `sudo` 的普通用户；直接以 root 安装时服务也以 root 运行，以便浏览整台机器；
- `node-pty` 不是必需依赖：缺少时终端自动回退到系统 `script` 伪终端；
- LibreOffice、ffmpeg、7z、poppler、zip 等可选预览组件不自动安装，安装结束会按发行版打印对应安装命令；
- 卸载时总是移除 systemd 服务、CLI 和 `install.env` 安装记录；安装目录 / `config.json` / `data/` 可选择保留或彻底删除；彻底删除还会清理 Bing 缓存，但不会碰用户自己的文件。

### 6. 可选：启用原生终端 PTY

安装包没有内置 `node-pty`，默认终端使用 `script` 回退，普通命令可用，但 `vim` / `htop` / `tmux` / `btop` 等全屏程序可能报终端尺寸错误或排版异常。

Debian / Ubuntu / Kali / Deepin：

```bash
sudo apt install -y build-essential python3
# 如果 npm 不存在：
# NodeSource 的 Node：sudo apt install -y nodejs
# 发行版自带 Node：sudo apt install -y npm
sudo bash /opt/filedeck/install-node-pty.sh
```

脚本默认设置 `NODEJS_ORG_MIRROR=https://npmmirror.com/mirrors/node`，避免 node-gyp 从 nodejs.org 下载头文件超时；需要时可用环境变量覆盖：

```bash
sudo env NODEJS_ORG_MIRROR=https://npmmirror.com/mirrors/node bash /opt/filedeck/install-node-pty.sh
```

Fedora / CentOS：

```bash
sudo dnf install -y gcc-c++ make python3 npm
sudo bash /opt/filedeck/install-node-pty.sh
```

Arch：

```bash
sudo pacman -S --needed base-devel python npm
sudo bash /opt/filedeck/install-node-pty.sh
```

脚本会自动处理 npm 12 默认拦截 `install/postinstall` 的问题，执行：

```bash
npm install-scripts approve node-pty
npm rebuild node-pty --foreground-scripts
```

并修复 `node_modules` 属主、重启服务。升级 Node.js 后需要重新运行一次脚本。

检查是否生效：

```bash
cd /opt/filedeck
node -e "import('node-pty').then(()=>console.log('node-pty OK')).catch(e=>console.log('fallback:', e.message))"
```

升级安装包会替换 `node_modules`，升级后需要重新执行一次安装脚本。

## 现在就能用

- 本机：<http://127.0.0.1:8090>
- 局域网：<http://172.20.135.2:8090>
- 密码：`beijing2008`（在 `config.json` 里，或在设置面板中修改）

服务已注册为 systemd 用户服务（`filedeck.service`），并开启了 linger，开机即启动。

> **详细的部署 / 使用 / 运维手册**：[docs/DEPLOY.md](docs/DEPLOY.md)——包含新机器前置依赖、ARM 部署、目录逐项说明、故障排查与安全建议。

```bash
systemctl --user status filedeck     # 查看状态
systemctl --user restart filedeck    # 改完配置后重启
systemctl --user stop filedeck       # 停止
journalctl --user -u filedeck -f     # 跟踪日志
```

> 如果 `systemctl --user` 报 “Failed to connect to bus”，先执行：
> `export XDG_RUNTIME_DIR=/run/user/$(id -u); export DBUS_SESSION_BUS_ADDRESS=unix:path=/run/user/$(id -u)/bus`

## 功能

- **目录浏览**：左侧懒加载目录树（可拖动边缘调宽、双击复位、一键折叠全部）、列表 / 网格切换、按名称 / 大小 / 时间排序、隐藏点文件开关；所有文件夹使用统一的高亮文字，当前文件夹及其全部上级文件夹用橙红色（浅色）/ 森林绿（深色）标出；面包屑全部高亮，只有最后一级使用同样的路径强调色；文件行 / 网格卡片悬停、键盘选中行、右键菜单使用比系统高 5% 的磨砂透明，网格缩略图图标与系统一致；窄窗口或超长路径自动换行
- **地址栏**：按 `Ctrl/⌘ + L` 或点面包屑末尾的铅笔，输入绝对路径直接跳转，支持 `~`
- **空白处右键菜单**：粘贴、新建文件 / 文件夹、刷新、排序方式、分组依据（类型 / 修改时间 / 大小）、查看（列表 / 网格 / 隐藏文件）、当前目录属性
- **收藏夹**：左侧目录树下方新增收藏夹，可填写标签和绝对路径添加；点击跳转，右键编辑 / 复制路径 / 删除；收藏项按顺序显示彩色数字标签，使用 SCI 配色循环，相邻项颜色不同；收藏夹与目录树之间的分隔条可拖动调高 / 调低，双击复位，高度和透明度跟随目录树
- **布局**：左侧目录树可用工具栏的「面板」按钮隐藏/显示（记忆状态）；目录树和右侧预览窗口都可拖动边缘调宽（双击复位）；设置 →「窗口布局」提供经典、终端/预览互换、终端通栏、专注终端、专注文件、极简等 7 套方案，也可自定义四个区域的位置（终端拆分方向在终端标题栏切换）；右侧终端可拖动左边界调宽，底部预览可拖动上边界调高，尺寸会记忆；手机端自动切换为抽屉 + 全屏预览的布局
- **预览弹窗**：点预览窗口右上角的扩展按钮，可把当前预览变成独立浮动窗口；左上角红 / 黄 / 绿三个按钮分别关闭、最小化、最大化，右上角还有「还原」按钮可直接回到侧栏；拖动标题栏移动窗口，拖 8 个边 / 角自由缩放，双击标题栏最大化 / 还原；关闭弹窗后预览内容不会重置；复制路径成功会在窗口右上角弹出「路径已复制」提示
- **侧栏层级**：每个文件夹前显示具体层级数字（`/` 为 0 级，`/home` 为 1 级…），不同层级用不同配色，可自定义或一键恢复默认
- **文件管理**：
  - 右上角「＋」→ 新建文件 / 新建文件夹 / 上传文件
  - 列表 / 网格视图都支持复选：点行首复选框、`Ctrl/⌘ + 点击` 切换、`Shift + 点击` 选范围、在空白处按住鼠标拖拽划选；表头复选框可全选当前目录；选中后右键可下载，多选可打包成 ZIP 下载（文件夹自动递归打包）
  - 多选后右键「创建压缩文件…」可在当前目录生成自定义名称的 ZIP；压缩文件名之后可右键「重命名…」修改
  - 选中 `.zip` / `.7z` / `.tar` 等压缩文件时，右键「解压到…」可解压到指定文件夹（默认以压缩包名新建文件夹）
  - 直接把文件拖进窗口即可上传，带进度条；同名文件会二次确认覆盖
  - 每一行右侧「⋯」或右键菜单：预览、下载、复制、剪切、粘贴、复制路径、属性、移到回收站、永久删除
  - 单个文件 / 文件夹、多选项目、文件窗口空白处右键都有「属性」；属性卡片采用 Win11 风格，显示类型、位置、真实大小（文件夹递归统计子文件）、文件 / 文件夹数量、时间、权限、所有者、inode / 链接等，多选时显示汇总和项目列表；卡片透明度跟随系统设置
  - `Ctrl/⌘ + C / X / V` 复制、剪切、粘贴；粘贴到同名位置会自动改名为 `name (1)`
  - `Delete` 移到回收站，`Shift + Delete` 永久删除；文件夹删除会递归处理并二次确认
  - 回收站：工具栏垃圾桶图标，可查看原路径 / 删除时间，支持还原、单个永久删除、清空
  - 受保护目录（`/`、`/etc`、家目录本身、项目目录等）拒绝删除 / 移出
- **快速定位**：`⌘K` / `/` 聚焦搜索，输入即筛当前目录，回车递归搜索（按文件名）；搜索框宽度贴合占位文字、文字居中，背景磨砂透明度与终端标签页统一；方向键、Enter、Delete 均按当前分组 / 排序后的可见顺序工作
- **终端**：右侧主窗口下方可展开终端（工具栏终端图标或 Ctrl + 反引号），背景与主窗口一致（含毛玻璃）；拖动上边缘调高、最大化/还原（放大到手动拖动的最大高度，即窗口高度的 78%）、最小化/恢复、隐藏、清屏、重连、字号 9~22px 可调；支持横向拆分为 2 / 3 / 4 个窗格，窗格之间的分隔条可拖动调宽、双击平均分配，每个窗格可独立添加多个标签页，标签栏、窗口拆分 / 字号选择控件及其下拉菜单都使用同一套磨砂透明度；终端配色方案整合在齿轮按钮打开的配色弹窗中，「跟随应用」会随系统深色 / 浅色切换高对比配色、透明度和文件窗口一致，并锁定自定义；终端配色 / 窗口布局弹窗都使用跟随系统的磨砂透明度，浅色主题下使用高对比文字；配色弹窗支持把当前方案「设为默认」，下次打开终端自动使用；终端会每 20~25 秒自动心跳，后台长时间空闲也不容易掉线；桌面端选中文字后 Ctrl+C / ⌘C 复制、Ctrl+V / ⌘V 粘贴，无选区时 Ctrl+C 仍发送 SIGINT；标题栏「复制文本」可在手机 / 桌面上打开可选择、可复制的纯文本面板；拖动调整窗口 / 面板尺寸时使用 rAF 合并更新，并降低 xterm 重排频率；内置 12 套终端配色（Dracula、Nord、Tokyo Night、One Dark、Gruvbox、Solarized、Monokai、GitHub、Catppuccin、深海玻璃等），也可自定义前景 / 背景 / 光标 / 选区 / ANSI 8 色和透明度；基于 node-pty，缺失时回退到 `script` 伪终端
- **预览器**：
  | 类型 | 实现 |
  |---|---|
  | 文本 / 代码 / 日志 | highlight.js 语法高亮，自动识别 UTF-8 / GB18030 / UTF-16 |
  | Markdown | markdown-it + DOMPurify，相对图片自动改写，相对链接可点；支持显示 / 隐藏标题大纲、拖动调整大纲宽度、点击跳转；大纲透明度比系统低 10%；预览文字可直接选择复制 |
  | 图片 | 缩放、1:1、适应、旋转、Ctrl+滚轮缩放 |
  | PDF | 内置 pdf.js 4.10 legacy 阅读器（带 WebKit 兼容 polyfill）：目录书签（可显示 / 隐藏、拖动调宽、透明度比系统低 10%）、文字查找、文字选中 / 复制、全屏、夜间模式、双页视图、连续滚动、适应宽度、缩放；工具栏背景跟随系统磨砂透明度；新标签页打开也使用同一阅读器 |
  | 视频 / 音频 | 原生播放器，Range 拖动 |
  | Word (.docx/.doc/.odt/.rtf) | docx-preview 前端渲染，失败可一键转 PDF |
  | Excel (.xlsx/.xls/.ods) / CSV | SheetJS 多工作表表格，限制前 200 行 × 40 列 |
  | PPT (.pptx/.ppt/.odp) | 服务端 LibreOffice 转 PDF 后预览（首次较慢，之后命中缓存） |
  | 压缩包 (zip/7z/tar/gz/rar…) | `7z l` 列目录，不解压落盘 |
  | R Markdown (.Rmd) | YAML 文档头 + R 代码块高亮（knitr 选项提取） |
  | Jupyter (.ipynb) | Markdown / 代码 / 流输出 / 表格 / 图片 / 报错单元；代码 cell 使用与终端标签页一致的磨砂背景 |
  | 字体 (ttf/otf/woff/woff2) | FontFace 加载 + 可调字号样例 |
  | HTML | `sandbox` iframe 预览（脚本禁用），可切源码 |
  | 其他 | 文件信息、下载、十六进制查看 |
- **文件名配色**：按文件类型着色（文件夹 / 图片 / 视频 / 音频 / PDF / Word / 表格（含 CSV、TSV）/ PPT / 压缩包 / 代码 / 网页 / Markdown / 文本；失效链接为灰色），文件名、大小、修改时间、类型标签使用同一种颜色；类型标签带实色底，换背景图后依旧清晰。代码与网页分开配色，且都与表格颜色有明显区分；PDF 与演示文稿也不再同属暖色。默认是一套色相区分明显、深浅色都清晰的 CNS 风格配色，可逐项自定义或一键恢复默认
- **外观自定义**：深 / 浅色模式；10 套主题色（Nature、Science、Cell、NEJM、JAMA、Lancet、NPG + 极光蓝 / 森林绿 / 琥珀金）
- **字体**：英文、中文分别设置；英文含 **Monaco**、Menlo、Consolas、Helvetica、Georgia；中文含系统 / 黑体 / 宋体 / 楷体 / 等宽；字重 400~700；字号 85%~130%
- **自定义背景**：上传图片（PNG/JPEG/WebP/GIF/AVIF，≤ 8MB），透明度 0~100%；越高背景越清晰、毛玻璃越薄；也可一键使用 **Bing 每日壁纸**。自定义图和 Bing 壁纸都会保留最近使用 6 张，可在设置里点缩略图切换；图片、背景模式、透明度和最近记录都保存在服务端，换浏览器不丢失
- **体验**：PWA 可添加到主屏幕、键盘导航、深浅色主题、毛玻璃背景；浅色主题下设置面板使用更深的高对比文字，Monaco 回退提示跟随当前主题强调色
- **手机自适应**：按屏幕宽度自动识别手机布局，收紧顶栏、加大行高、抽屉目录、全屏预览、PDF 工具栏横向滚动
- **安全**：密码可在设置面板修改，修改后其他设备立即失效

#### 截图

| 目录 | Markdown |
|---|---|
| ![目录](docs/screenshots/02-list.png) | ![Markdown](docs/screenshots/03-markdown.png) |

| 表格 | 手机端 |
|---|---|
| ![表格](docs/screenshots/04-sheet.png) | ![手机端](docs/screenshots/14-mobile-preview.png) |

| R Markdown | Jupyter Notebook |
|---|---|
| ![Rmd](docs/screenshots/09a-rmd.png) | ![Notebook](docs/screenshots/09b-notebook.png) |

| 设置面板 | 新建 / 上传菜单 |
|---|---|
| ![设置](docs/screenshots/11a-settings.png) | ![菜单](docs/screenshots/15-new-menu.png) |

| 长路径（1000px 宽） | 长路径（手机） |
|---|---|
| ![长路径](docs/screenshots/16-breadcrumb.png) | ![长路径手机](docs/screenshots/17-breadcrumb-mobile.png) |

| 侧栏层级标记 | 回收站 |
|---|---|
| ![层级](docs/screenshots/18-levels.png) | ![回收站](docs/screenshots/19-trash.png) |

| 地址栏（Ctrl+L） |
|---|
| ![地址栏](docs/screenshots/20-address.png) |

| PDF 阅读器（目录） | PDF 夜间模式 |
|---|---|
| ![PDF](docs/screenshots/21-pdf.png) | ![PDF 夜间](docs/screenshots/22-pdf-night.png) |

| 终端 | 手机布局 |
|---|---|
| ![终端](docs/screenshots/23-terminal.png) | ![手机](docs/screenshots/24-mobile.png) |

## 快捷键

| 键 | 作用 |
|---|---|
| `↑` / `↓` | 上下移动光标 |
| `Enter` | 打开文件夹 / 预览文件 |
| `Delete` | 移到回收站 |
| `Shift + Delete` | 永久删除 |
| `Ctrl/⌘ + C / X / V` | 文件窗口：复制 / 剪切 / 粘贴文件或文件夹 |
| `Ctrl/⌘ + C` | 预览窗口：先选中文字，再复制选中内容（不会复制文件条目） |
| `Ctrl/⌘ + L` | 打开地址栏输入路径 |
| `Ctrl + 反引号` | 显示 / 隐藏终端 |
| PDF 内 `Ctrl/⌘ + F` | PDF 文字查找 |
| PDF 内 `←` / `→` | 上一页 / 下一页 |
| `Backspace` | 返回上级目录 |
| `Esc` | 关闭菜单 / 搜索 / 预览 / 地址栏 |
| `/` 或 `⌘K` | 聚焦搜索框 |

## 配置

`config.json`（首次启动自动生成，权限 600）：

```json
{
  "host": "0.0.0.0",
  "port": 8090,
  "roots": ["/"],
  "password": "beijing2008",
  "secret": "……",
  "readOnly": false,
  "maxUploadMB": 2048,
  "appName": "FileDeck"
}
```

- `roots`：允许浏览和写入的根目录白名单，默认整个 `/`。想收窄成家目录 + 数据盘：
  ```json
  "roots": ["/home/sunyaoyu", "/mnt/data"]
  ```
  所有路径都会做 `realpath` 校验，`..` 和指向白名单外的软链接都会被拒绝。
- `readOnly`：改成 `true` 会隐藏所有新建 / 上传 / 删除入口，服务端也会拒绝写操作。
- `maxUploadMB`：单文件上传上限，默认 2048（2GB）。
- `password`：登录密码。也可以在网页「设置 → 修改密码」直接改，无需重启。
- `port` / `host`：监听地址。只给本机用可改 `host: "127.0.0.1"`。
- 背景图片保存在项目下的 `data/` 目录；背景模式 / 透明度保存在 `data/appearance.json`，所以换浏览器、换设备后背景仍然保留；回收站位于 `data/trash/`。

## 部署 / 迁移 / 换机

### 源码安装（开发机 / 当前机器）

新机器优先使用上面的发行包。直接从源码安装：

```bash
# 系统级（推荐 Kali / 无桌面 / 需要开机自启）
sudo bash scripts/install.sh --port 8090 --lan --password 'beijing2008'

# 用户级（不需要 root）
bash scripts/install.sh --user --prefix "$HOME/.local/share/filedeck"

# 兼容旧参数（发行包已预构建，--fast 为空操作）
bash scripts/install.sh --fast
```

脚本会做这些事：

1. 检查 Node.js 20.19+ / 22.12+（Vite 8 的最低要求）；
2. `npm install` + `npm run build`；
3. 按**当前目录**生成 systemd 服务（默认 `~/.config/systemd/user/filedeck.service`，`--system` 则为 `/etc/systemd/system/filedeck.service`），`enable` + `restart`；
4. 用户级模式尝试 `loginctl enable-linger $USER`（开机无需登录也启动）；
5. 等待 `/healthz` 通过，打印本机 / 局域网地址、密码、缺失的可选依赖。

> 不要用 `sudo` 直接运行 `install.sh`（`--system` 模式除外，脚本会自己调用 sudo）；否则 `node_modules` / `dist` 会变成 root 所有，后续普通用户无法构建。

### 改名 / 移动到别的目录

1. `systemctl --user stop filedeck`
2. 把整个目录搬走（务必保留 `config.json` 和 `data/`，密码和背景图在里面）
3. 进入新目录执行 `bash scripts/install.sh --fast`

systemd 里记录的是**绝对路径**（包括当前 Node 的路径），移动目录、切换 Node 版本后都要重跑一次安装脚本，否则服务会指向旧路径（典型现象：`status=203/EXEC` 或日志里还是旧目录）。脚本会自动覆盖旧 unit，不需要手工编辑。

### 换一台 Ubuntu / Kali ARM（摘要）

完整步骤、前置检查、防火墙、ARM 编译依赖见 **[docs/DEPLOY.md](docs/DEPLOY.md)**。最短流程：

1. 装 Node.js 20.19+ 或 22.12+（推荐 22 LTS）：
   ```bash
   # 方式一：nvm
   curl -o- https://raw.githubusercontent.com/nvm-sh/nvm/v0.40.1/install.sh | bash
   source ~/.nvm/nvm.sh && nvm install 22 && nvm alias default 22

   # 方式二：NodeSource
   curl -fsSL https://deb.nodesource.com/setup_22.x | sudo -E bash -
   sudo apt install -y nodejs
   ```
2. 装编译工具 + 可选预览依赖（缺失只会让对应格式降级）：
   ```bash
   sudo apt update
   sudo apt install -y build-essential python3 \
     libreoffice ffmpeg p7zip-full poppler-utils fonts-noto-cjk zip
   ```
3. 把项目目录拷过去（**不要带 `node_modules`**；`dist` 可带可不带），执行：
   ```bash
   cd ~/FileDeck
   bash scripts/install.sh
   ```
4. 访问脚本打印的地址；密码沿用 `config.json`，没有该文件则首次启动随机生成（见日志或 `config.json`）。
5. 另一台设备打不开时先查防火墙和监听地址，见文档第 8 节。

Kali ARM 说明：

- `npm install` 的大部分依赖是纯 JS；`node-pty` 是 optionalDependency，编译失败也不影响安装，终端会自动回退到系统 `script` 命令；
- 终端回退需要 `util-linux`（Kali / Ubuntu 默认自带 `script`）；
- LibreOffice / ffmpeg / 7z / poppler 都有 arm64 包，按需安装；
- **Monaco 是 macOS 自带字体**，Linux 上一般不存在，选择 Monaco 时会自动回退到 Menlo / Consolas / DejaVu Sans Mono；想要真正的 Monaco 可以把字体文件装到系统字体目录，或改用 Menlo / 等宽。

### 开机自启

默认是 **systemd 用户服务 + linger**：`install.sh` 已经 `systemctl --user enable` 并尝试开启 linger（开机、未登录也启动）。若提示权限不足：

```bash
sudo loginctl enable-linger $USER
```

验证：

```bash
systemctl --user is-enabled filedeck
loginctl show-user $USER -p Linger   # 应为 Linger=yes
```

如果机器没有桌面、`systemctl --user` 连不上 bus，或希望由系统级 systemd 直接拉起，改用：

```bash
bash scripts/install.sh --system    # /etc/systemd/system/filedeck.service
sudo systemctl status filedeck
```

两种模式不要同时启用，否则会抢 8090 端口。

### 卸载

```bash
# 交互选择保留或彻底删除
bash scripts/uninstall.sh

# 保留安装目录、config.json、data/
bash scripts/uninstall.sh --keep

# 彻底删除安装目录、config.json、data/、Bing 缓存和安装记录
bash scripts/uninstall.sh --purge --yes
```

交互模式选择「彻底删除」后还需输入 `DELETE` 确认。`--purge` 在非交互环境必须配合 `--yes`。

### 没有 systemd 的环境

```bash
bash scripts/start.sh       # 前台运行，Ctrl+C 结束
```

## 安全说明

这是**把整台机器读写权限暴露在网络上**的服务，请至少做到：

1. 不要直接把 8090 映射到公网。外网访问用 Tailscale / WireGuard，或前置 Caddy 做 HTTPS + Basic Auth。
2. 密码不要用弱口令；共享网络下强烈建议把 `roots` 收窄到必要目录，或临时把 `readOnly` 设为 `true`。
3. 永久删除有二次确认，普通删除会先进入回收站；但回收站不是备份，清空后无法恢复，重要数据请自行备份。
4. **终端等于把服务用户的 shell 交给任何拿到密码的人**；共享网络下建议不用时隐藏终端，或把 `readOnly` 设为 `true`（只读模式会同时禁用终端）。
5. 登录有失败限流（同 IP 连续 8 次失败锁 5 分钟）。
6. Cookie 为 HttpOnly + SameSite=Lax；修改密码会轮换签名密钥，其他设备立即失效。

## 开发

```bash
npm install
npm run dev          # Vite 前端 http://127.0.0.1:5199
node server/index.mjs  # 另一个终端：API + 生产静态文件 http://127.0.0.1:8090
npm run build        # 构建到 dist/
npm run typecheck    # TypeScript 类型检查（tsc --noEmit）
npm run test:ui      # Playwright 冒烟测试（36 项，浏览 / 预览链路 / Markdown 大纲 / 文字复制）
npm run test:write   # Playwright 写入链路测试（16 项：新建 / 上传 / 删除 / 配色 / 字体 / 背景）
npm run test:files   # 文件操作测试（22 项：复制 / 剪切 / 粘贴 / 回收站 / 地址栏 / 侧栏 / 层级配色）
npm run test:pdf     # PDF 专项测试（9 项：文字层 / 选中 / 复制 / 全屏 / 目录透明度 / 调宽 / 隐藏）
npm run test:window  # 预览弹窗测试（14 项：打开 / 拖动 / 8 向缩放 / 最大化 / 最小化 / 复制提示 / 还原 / 关闭）
npm run test:select  # 多选 / 打包下载测试（12 项：复选 / 全选 / 范围选 / 鼠标划选 / ZIP 内容 / 网格多选）
npm run test:archive # 压缩 / 重命名 / 解压测试（6 项：创建 ZIP / 改名 / 解压到指定目录）
npm run test:bgmenu  # 空白右键菜单测试（8 项：多选操作 / 新建子菜单 / 分组 / 网格 / 属性 / 菜单不透明度）
npm run test:terminal # 终端测试（22 项：打开 / 跟随应用透明度 / 拆分 / 拖动调宽 / 标签页 / 方向切换均分 / 最大化 / 还原 / 关闭窗格 / 跟随应用锁定 / 磨砂弹窗与下拉 / 主题 / 下拉滚轮 / 自定义配色 / 设为默认 / 文本复制 / Ctrl+C 复制 / Ctrl+V 粘贴）
npm run test:layout   # 窗口布局测试（11 项：布局弹窗 / 内容透明度 / 选中主题色 / 下拉菜单透明度 / 互换 / 终端调宽 / 预览调高 / 拆分方向 / 层级循环 / 自定义布局）
npm run test:keyboard # 键盘导航测试（6 项：分组排序 / 悬停不透明度 / 上下键顺序 / 选中不透明度 / 无报错）
npm run test:favorites # 收藏夹测试（11 项：添加 / 序号 / 颜色 / 拖动 / 跳转 / 右键编辑 / 复制路径 / 删除 / 持久化）
```

Vite 已配置 `/api` 代理到 8090。

### 外观自定义

右上角齿轮 → 设置：

- **主题色**：Nature 红、Science 蓝、Cell 青、NEJM 橙红、JAMA 紫、Lancet 蓝绿、NPG 天蓝、极光蓝、森林绿、琥珀金
- **字体**：英文 / 中文分开选择；字数重 400~700；字号 85%~130%
- **文件名配色**：默认按类型着色，**代码与网页分开**，失效链接为灰色，PDF 与演示文稿使用明显不同的色相；可逐个调整，也可「一键恢复默认 CNS 配色」
- **目录层级颜色**：0~7 级各一种颜色，2 / 5 / 6 级使用差异明显的黄、青、粉；数字标记显示实际层级，颜色严格按 0~7 循环——8 级用回 0 级、9 级用 1 级，依次类推
- **背景**：上传图片后自动启用毛玻璃，透明度 0~100%；100% 时几乎完全透出原图；也可以选「Bing 每日壁纸」，每天自动更新为 Bing 当日壁纸
- **密码**：当前密码 + 新密码两次确认

系统设置里的主题、主题色、字体、字重、字号、文件名 / 层级配色、窗口布局、背景来源 / 透明度 / 最近 6 张背景，全部同步保存在服务端 `data/appearance.json` 和 `data/backgrounds/`，换浏览器或换设备后保持一致。浏览器 localStorage 仅作为加载前的快速缓存。

### 目录结构

```
server/
  index.mjs      HTTP 服务、鉴权、Range、静态托管、新建/删除/上传
  config.mjs     配置加载 / 首次生成密码 / 保存配置
  paths.mjs      路径白名单与 realpath 校验
  preview.mjs    类型判定、文本解码、LibreOffice/ffmpeg/7z、搜索
src/
  App.tsx        路由状态（?path= 深链）、键盘、上传、菜单与对话框
  theme.ts       主题色、文件类型配色、中英文字体、背景毛玻璃
  components/    Sidebar / FileList / PreviewPane / SettingsPanel / TrashPanel / TerminalPanel / Dialogs
  preview/       Text / Markdown / Rmd / Notebook / PdfViewer / Media / Office / Misc
  styles.css     设计系统（CSS 变量 + 深色/浅色 + 毛玻璃）
scripts/
  install.sh     一键安装 / 重新部署 / 开机自启
  uninstall.sh   停止并移除服务
  start.sh       前台运行
  smoke.mjs      Playwright 冒烟测试
  write-ui.mjs   文件写入测试
  features3.mjs  文件操作 / 回收站 / 侧栏测试
  pdf-features.mjs  PDF 文字层 / 选中复制 / 全屏测试
  preview-window.mjs 预览弹窗拖动 / 缩放 / 红黄绿按钮测试
  selection-zip.mjs  多选 / 全选 / 范围选择 / ZIP 打包测试
  archive-actions.mjs 创建压缩文件 / 重命名 / 解压测试
  bg-menu.mjs     空白右键菜单 / 分组 / 属性测试
  terminal.mjs    终端最大化 / 还原测试
  layout.mjs      窗口布局 / 层级颜色循环测试
  keyboard.mjs    分组 / 排序后的键盘导航测试
docs/
  DEPLOY.md      部署 / 使用 / 运维手册（新机器、ARM、故障排查）
  screenshots/   README 截图
data/            运行时数据：回收站、背景图（首次启动生成）
dist/            前端构建产物（npm run build 生成）
config.json      运行配置：端口、密码、roots、只读（首次启动生成）
```

### API 一览

| 方法 | 路径 | 说明 |
|---|---|---|
| POST | `/api/login` | `{password}` → 种 Cookie |
| GET | `/api/session` | 登录状态 |
| GET | `/api/list?path=` | 目录列表 |
| GET | `/api/meta?path=` | 元信息 |
| GET | `/api/usage?path=` | 递归统计文件夹真实大小、文件数和子文件夹数 |
| GET/POST/DELETE | `/api/favorites` | 收藏夹列表 / 添加 / 删除 |
| GET | `/api/text?path=` | 文本（自动编码检测，最大 512KB） |
| GET | `/api/file?path=&download=1` | 原始字节，支持 Range |
| GET | `/raw/<绝对路径>` | 同上，用于 HTML 相对资源解析 |
| GET | `/api/thumb?path=&w=` | 图片/视频/PDF 缩略图 |
| GET | `/api/convert?path=` | Office → PDF（缓存） |
| GET | `/api/archive?path=` | 压缩包条目 |
| GET | `/api/search?path=&q=` | 按文件名递归搜索 |
| POST | `/api/create` | `{path,type:'file'|'dir',content?}` |
| POST | `/api/delete` | `{path}` 永久删除文件/文件夹（递归） |
| POST | `/api/transfer` | `{source,targetDir,mode:'copy' 或 'cut'}` 复制 / 剪切 |
| POST | `/api/compress` | `{paths, name}` 创建 ZIP |
| POST | `/api/rename` | `{path, name}` 重命名 |
| POST | `/api/extract` | `{path, targetDir}` 解压到指定目录 |
| GET/POST | `/api/trash` | 列出 / 移入回收站 |
| POST | `/api/trash/restore` | `{id}` 还原 |
| POST | `/api/trash/purge` | `{id}` 或 `{all:true}` 永久删除 |
| WS | `/term` | 鉴权后的终端（node-pty / script） |
| POST | `/api/upload?path=&name=&overwrite=1` | 原始字节上传（流式） |
| POST | `/api/download-zip` | `{paths:[...]}` 或表单 `paths`，流式打包 ZIP（文件夹递归） |
| POST | `/api/password` | `{current,next}` 修改密码 |
| GET/POST/DELETE | `/api/background` | 读取 / 上传 / 删除当前自定义背景图 |
| GET | `/api/background/history` | 最近 6 张自定义图 / Bing 壁纸 |
| POST | `/api/background/select` | 选择最近背景 |
| GET | `/api/background/image?id=` | 指定自定义背景图 |
| GET/POST | `/api/appearance` | 全部系统设置 + 背景状态（服务端保存，多浏览器共享） |
| GET | `/api/bing` | Bing 每日壁纸元信息（当天最新） |
| GET | `/api/bing/image` | Bing 每日壁纸图片（服务端缓存） |

## 已知限制

- Office 转 PDF 首次约 0.5~3 秒（LibreOffice 冷启动），结果按 `mtime+size` 缓存到 `~/.cache/filedeck`。
- 文本预览超过 512 KB 截断；语法高亮只对常见语言生效。
- HTML 预览禁用脚本；相对资源通过 `/raw/` 解析。
- 移动端 PDF 依赖浏览器自带阅读器，Safari 与 Chrome 的分页行为略有差异。
- 搜索只匹配文件名，不搜文件内容；最多 8 层、3 万个条目。
- 上传为单文件流式写入，不支持断点续传；同名覆盖会直接替换。
- 多选 / 文件夹打包下载由服务端 `zip` 完成，需要系统安装 `zip`；软链接按链接本身写入 ZIP，不跟随目标。
- 解压由 `7z` 完成；出于安全考虑，包含 `../`、绝对路径或软链接的压缩包会被拒绝解压。
- 回收站不是备份：清空或单个永久删除后不可恢复；重要目录建议先设为 `readOnly` 或收窄 `roots`。
- 复制 / 剪切 / 粘贴目前一次处理一个条目；同名粘贴会自动改名，不会覆盖。
- PDF 阅读器使用 pdf.js 4.10 legacy 构建，并对 `Promise.withResolvers`、`Map.getOrInsert*` 做了 polyfill，兼容 Safari / iPhone / 旧版 Edge；不建议再直接升级到 pdf.js 6（它依赖 Safari 尚未实现的 `Map.getOrInsertComputed`）。
- PDF 目录来自文件内嵌书签；没有书签的 PDF 会提示“没有书签目录”。
- PDF 连续滚动模式最多渲染前 300 页；页数更多的 PDF 会自动截断并提示。
- PDF 夜间模式通过画布反色实现，扫描件/图片也会一起反色。
- PDF 文字查找只对含文本层的 PDF 生效，最多扫描 1000 页；纯图片扫描件需要先 OCR。
- PDF 阅读器会把 pdf.js 的文字层叠加在 canvas 上，所以文字可以选中 / 复制；如果 PDF 本身是扫描件（没有文字层），仍然无法复制，需要先 OCR。
- PDF 全屏使用浏览器原生 Fullscreen API；iPhone Safari 等不支持元素全屏的浏览器会自动降级为固定定位铺满视口。
- 终端拿到的是服务用户的 shell 权限，请务必保护好密码；`readOnly` 为 `true` 时终端被禁用。
- 暂不支持 EPUB、CAD、AI 等专业格式（会回退为下载 + 十六进制）。