# 📝 Writing Desktop — Markdown 桌面编辑器

> 基于 [JosephErnest/writing](https://github.com/josephernest/writing) 进行 **Electron 桌面化与工程化二次开发**。默认介绍使用中文，下面可展开查看原始/英文详细文档。

## 项目简介

这是一个面向 Windows 的轻量 Markdown / LaTeX 写作工具。在原有浏览器编辑器基础上，我补充了 Electron 桌面入口、本地文档管理、文件夹工作流、导出能力与自动化测试，使它更适合作为日常离线写作与桌面应用使用。

### 主要改动

- 🖥️ **Electron 桌面化**：增加 Windows 桌面入口，并支持 EXE / Portable 构建
- 📁 **本地文档管理**：支持文档、图片、文件夹的保存、打开、复制、移动、重命名与删除
- ✍️ **Markdown + LaTeX**：优化 MathJax 数学公式实时预览、同步滚动和公式刷新体验
- 📄 **导出能力**：支持 PDF 与长图导出，以及本地 `.md` / `.markdown` 文件打开
- 🔗 **Windows 集成**：支持文件关联与“打开方式”注册
- 🧪 **自动化测试**：覆盖渲染、API、Electron 文件打开、UI 点击流程及数学公式回归测试
- 💾 **离线运行**：核心前端依赖本地化，减少对外部 CDN 的依赖

## 技术栈

`Electron` · `JavaScript` · `Node.js` · `Express` · `HTML/CSS` · `MathJax` · `PowerShell`

## 项目定位

这个仓库主要展示我对现有开源 Web 项目进行 **阅读、二次开发、桌面化、工程化和维护优化** 的能力；原始 Writing 项目的作者与许可证信息保留在下方详细文档中。

<details>
<summary><b>🌍 English / Upstream & detailed documentation — 点击展开</b></summary>

<br>
Writing
=======

**Writing** is a lightweight distraction-free text editor, in the browser.

Live version: [Writing](https://josephernest.github.io/writing/).

<img src="http://i.imgur.com/c56hDwi.gif" />

Tag Updates
----

### v1.5.3 (2026-03-06)
Compared with `backup-v1.5.2-before-electron-20260305`, this version focuses on the Windows desktop workflow and the new document storage model:

- Added a full Electron desktop entry (`electron/main.js`) and Windows packaging flow for `quick` and `portable` builds.
- Switched server-side document storage to a folder/doc-based layout so each document can keep its own image files together.
- Updated the admin page with folder-oriented management, improved right-click actions, and image/document handling fixes.
- Tuned preview interaction for the desktop editor, including reduced preview jitter for math-heavy documents, 180ms delayed preview refresh while typing math-heavy content, and manual click-based preview syncing.
- Improved preview click-to-editor navigation so the left editor scroll position aligns more closely with the clicked preview height.
- Added lockfile and packaging-related project updates needed for reproducible desktop builds.
- Repository note: `writing` is kept as the fallback baseline to recover from bad desktop changes.
- Official desktop releases and future desktop changes should continue in `writingDesktop`; `writing` is updated only when syncing a verified stable version.

### v1.5 (2026-02-28)
Compared with `v1.4`, this version added the local document workflow:

- Added server-side APIs for image upload and document CRUD.
- Added a dedicated admin page to list/open/delete documents and images.
- Added desktop launcher entry (`desktop.js`) and packaging config (`package.json`) for Windows EXE build.

Issue Fix Notes
----

### 2026-02-28: font-size + LaTeX 占位符泄漏（已修复）

- **问题现象**:
  当文本使用 `<span style="font-size:1.5em">...</span>` 包裹且内部包含 LaTeX（如 `$n$`、`$S_n$`）时，预览区可能显示 `%%MATHBLOCKxx%%`。
- **触发示例**:
  `<span style="font-size:1.5em">①定义法，要求出前 $n$ 项和 $S_n$ 的通项公式</span>`
- **原因**:
  Markdown 转换中占位符恢复顺序不正确，导致 `MATHBLOCK` 占位符在某些路径下未被最终恢复。
- **修复方案**:
  在 `index.html` 的 `converter.makeHtml` 中，将恢复顺序调整为先恢复 `%%FONTSPAN%%`，再恢复 `%%MATHBLOCK%%`。
- **若页面仍显示旧行为**:
  1. 重新启动桌面版程序。
  2. 浏览器强制刷新：`Ctrl+F5`。
  3. 或使用无痕窗口访问本地服务地址。

Installation
----

### 桌面版使用

开发时可直接启动 Electron 桌面版：

```powershell
cd D:\Projects\writing
npm.cmd run start:electron
```

生成目录版 Windows 程序：

```powershell
cd D:\Projects\writing
npm.cmd run build:quick
```

生成便携 EXE：

```powershell
cd D:\Projects\writing
npm.cmd run build:portable
```

打开 Markdown 文件：

- 可以把 `.md` 文件拖到已打开的编辑器窗口中。
- 也可以在 Windows 里右键 `.md` 文件，选择“打开方式”，再选择打包后的 `Writing.exe`。
- 通过 EXE 打开的外部文件会先加载到编辑器中；为了避免误覆盖原文件，保存时请使用编辑器里的“另存为”保存到本地文档库。

把 Writing 加入 Windows 的“打开方式”列表：

```powershell
cd D:\Projects\writing
npm.cmd run register:open-with
```

这个命令会把 `dist-electron\win-unpacked\Writing.exe` 注册到当前 Windows 用户的 `.md` / `.markdown` 打开方式列表，不需要管理员权限，也不会自动改默认打开方式。

如果希望同时把默认打开方式设为 Writing，可以直接运行脚本并加参数：

```powershell
cd D:\Projects\writing
.\tools\register-file-association.ps1 -SetDefault
```

移除 Writing 的打开方式注册：

```powershell
cd D:\Projects\writing
npm.cmd run unregister:open-with
```

#### 自动化测试

项目提供自动化测试入口。默认测试会先做纯渲染规则回归，再测试 EXE/桌面桥接打开 Markdown 文件，然后启动 Electron 做预览/公式渲染回归，最后启动本地服务做 API 冒烟测试。

```powershell
cd D:\Projects\writing
npm.cmd test
```

单独测试纯渲染规则：

```powershell
cd D:\Projects\writing
npm.cmd run test:rendering
```

单独测试桌面版打开外部 Markdown 文件：

```powershell
cd D:\Projects\writing
npm.cmd run test:open-file
```

单独测试预览和公式渲染：

```powershell
cd D:\Projects\writing
npm.cmd run test:preview
```

单独测试后端 API：

```powershell
cd D:\Projects\writing
npm.cmd run test:api
```

单独测试真实 UI 点击流程：

```powershell
cd D:\Projects\writing
npm.cmd run test:ui
```

发布前做完整测试和快速构建：

```powershell
cd D:\Projects\writing
npm.cmd run test:full
```

如果要用指定 Markdown 文件测试，可以使用：

```powershell
cd D:\Projects\writing
npm.cmd run preview:harness -- --file ".\test-fixtures\preview-math-sample.md"
```

测试输出默认写入 `.cache` 下的明确子目录。测试通过并确认不再排查后，可以清理本轮测试输出。
预览测试会同时生成完整预览图和高清分块图，并自动检查正文缺失、公式数量不一致、MathJax 错误、红色局部公式错误、占位符泄漏和残留公式源码。

#### 功能

1. **保存文档到本地服务**
   - 在编辑器中点击左下角的 💾 图标
   - 输入文档名称（自动添加 .md 后缀）
   - 文档保存到本地数据目录的 `documents` 子目录

2. **管理界面功能**
   - 桌面版可通过菜单打开管理界面
   - 本地服务启动后，也可以访问当前服务地址下的 `/admin.html`
   - 查看所有已保存的文档
   - 打开文档（在新标签页的编辑器中打开）
   - 删除文档
   - 查看所有上传的图片
   - 删除图片
   - 搜索文档和图片

3. **数据持久化**
   - 桌面版数据默认保存在系统应用数据目录下的 `WritingDesktop` 文件夹。
   - 本地开发模式可通过 `WRITING_DATA_DIR` 指定数据目录。
   - 重启桌面程序不会丢失已保存的文档和图片。

4. **离线运行**
   - 编辑器页面所需的 MathJax、jQuery、html2canvas 已放在项目 `vendor` 目录中。
   - 数学公式渲染、基础编辑和长图导出不依赖外部 CDN。
   - 页面已移除 Google Analytics 统计脚本，桌面版不会因为统计代码主动访问 Google。

#### 主要文件结构

- `index.html`：编辑器页面结构和样式。
- `writing-editor-app.js`：编辑器交互逻辑，包括保存、打开文档、PDF/长图导出、预览同步和快捷键。
- `admin.html`：管理页面结构和样式。
- `writing-admin-app.js`：管理页交互逻辑，包括文件夹、文档、图片列表、复制移动、重命名和删除。
- `writing-math-rendering.js`：Markdown 转 HTML 前后的数学公式预处理、保护和恢复。
- `writing-preview-buffer.js`：右侧预览区双缓冲渲染，减少公式刷新闪烁。
- `writing-document-api.js`：前端访问本地 `/api/*` 接口的封装。
- `server/`：本地 Express 服务，负责文档、图片、文件夹等数据操作。
- `electron/`：Electron 桌面窗口、PDF 导出和 preload 桥接。
- `tools/`：自动化预览、API 和 UI 点击测试工具。

使用说明（快捷键）
----

说明：Windows/Linux 使用 `Ctrl`，macOS 使用 `Command`（`Cmd`）。

### 全局快捷键（页面任意位置）

- `Ctrl + D`：切换显示模式（仅编辑 / 仅预览 / 左右分栏）
- `Ctrl + P`：打印或导出 PDF
- `Ctrl + S`：保存当前文档到服务器
- `Ctrl + Shift + S`：另存为新文档
- `Ctrl + Shift + O`：打开本地 `.md` 文件
- `Ctrl + Shift + L`：开启 / 关闭 LaTeX 数学公式渲染
- `Ctrl + Shift + D`：切换深色模式
- `Ctrl + Shift + R`：切换 Roman / Sans-serif 字体
- `Ctrl + Shift + H`：打开帮助面板（等同点击左下角 `?`）
- `Ctrl + Shift + E`：导出长图
- `Esc`：关闭帮助面板
- `F11`：浏览器全屏（大多数浏览器可用）

### 编辑区快捷键（光标在编辑框时）

- `Ctrl + B`：对选中文本加粗 / 取消加粗
- `Ctrl + Shift + >`：放大选中文本字号（`1.2em -> 1.5em -> 2em -> 取消`）
- `Ctrl + Shift + <`：缩小选中文本字号（反向调整）
- `Ctrl + Shift + J`：合并选中内容中的空行
- `Ctrl + Shift + K`：扩展选中内容行间距（增加空行）

### 编辑器内置快捷键（Pagedown）

- `Ctrl + I`：斜体
- `Ctrl + Q`：引用块
- `Ctrl + K`：代码块
- `Ctrl + G`：插入图片
- `Ctrl + O`：有序列表
- `Ctrl + H`：标题
- `Ctrl + R`：水平分割线
- `Ctrl + Z`：撤销
- `Ctrl + Y` 或 `Ctrl + Shift + Z`：重做

说明：`Ctrl + L`（插入链接）和 `Ctrl + U`（无序列表）在当前项目中已禁用。


Why another Markdown editor? Why not just use StackEdit?
----
There are many online editors that support Markdown but:

* half of them don't support LaTeX / MathJax (for math formulas)
* some of them do, but have a **1-sec delay between keypress and display**, and I find this annoying, see e.g. [StackEdit](https://stackedit.io)
* some of them have annoying flickering each time you write new text, once math is present on the page
* most of them are not minimalist / distraction-free enough for me

That's why I decided to make **Writing**:

* open-source
* no server needed, you can run it offline
* fast rendering (no delay when writing / no flickering of math equations)
* **just what you need: write, preview, save the code, print or save as PDF, and nothing else**
* LPWP website, a.k.a. "Landing Page=Working Page", i.e. the first page that you visit on the website is the page *where things actually happen*, that means that there is no annoying welcome page or login page, etc.

About
----
Author: Joseph Ernest ([@JosephErnest](https://twitter.com/JosephErnest))

Other projects: [BigPicture](http://bigpicture.bi), [bigpicture.js](https://github.com/josephernest/bigpicture.js), [AReallyBigPage](https://github.com/josephernest/AReallyBigPage), [SamplerBox](http://www.samplerbox.org), [Void](https://github.com/josephernest/void), [TalkTalkTalk](https://github.com/josephernest/TalkTalkTalk), [sdfgh](https://github.com/josephernest/sdfgh), [RaspFIP](https://github.com/josephernest/RaspFIP/), [Yopp](https://github.com/josephernest/Yopp), etc.

Sponsoring and consulting
----

I am available for Python, Data science, ML, Automation consulting. Please contact me on https://afewthingz.com for freelancing requests.

Do you want to support the development of my open-source projects? Please contact me!

I am currently sponsored by [CodeSigningStore.com](https://codesigningstore.com/). Thank you to them for providing a DigiCert Code Signing Certificate and supporting open source software.

License
----
MIT license

Dependencies
---
**Writing** uses [Pagedown](https://code.google.com/archive/p/pagedown/), [Pagedown Extra](https://github.com/jmcmanus/pagedown-extra), [MathJax](https://www.mathjax.org/), StackOverflow's [editor code](https://gist.github.com/gdalgas/a652bce3a173ddc59f66), and the [Computer Modern](http://cm-unicode.sourceforge.net/) font.

*Note: Some of these libraries have been slightly modified (a few lines of code), to make it work all together, that's why they are included in this package.*

![](https://gget.it/pixel/writing.png)

### v1.5.2 (2026-03-04)
Compared with `v1.5.1`, this version introduces document-folder workflow and admin batch operations:

- Added document-folder metadata persistence (`config/documents-meta.json`) in API.
- Added folder APIs: list/create/rename/delete.
- Added document APIs: rename/move/copy with folder-awareness.
- Upgraded admin page with folder pane, multi-select, clipboard operations (copy/cut/paste), and rename actions.
- Upgraded editor save dialog to select folder and keep current document folder context.

</details>
