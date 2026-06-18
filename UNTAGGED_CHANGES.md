## v1.5.3

- 修改文件：`index.html`、`mathjax-editing_writing.js`
- 修改内容：补充 `\(...\)` 与 `\[...\]` 数学分隔符的保护与预处理逻辑；修正 MathJax 行内 `\(...\)` 分隔符配置。
- 修改说明：修复复制题解 Markdown 后，块级公式与行内公式不能完整渲染的问题。

- 修改文件：`package.json`、`tools/preview-harness.js`、`test-fixtures/preview-math-sample.md`
- 修改内容：新增 Electron 自动预览测试器，支持加载测试 Markdown、自动截图、导出预览 HTML、记录日志，并提供 watch 模式监听测试文件和前端渲染文件变化。
- 修改说明：减少手工测试、截图和肉眼比对成本，让后续渲染改动可以直接自动验收。

- 修改文件：`desktop.js`、`electron/main.js`、`electron/window-config.js`、`server/index.js`、`server/app-config.js`
- 修改内容：抽离桌面启动常量、窗口定义和服务端运行常量；把 Electron 主进程里重复的窗口创建逻辑合并为统一入口，并把服务端的路径/目录配置从 `server/index.js` 顶部拆到独立配置模块。
- 修改说明：降低入口文件的耦合度和重复代码量，让桌面版启动配置、窗口配置和服务端基础常量都有清晰归属，后续维护时不需要再在多个大文件里同时找同一组参数。

- 修改文件：`index.html`、`writing-preview-buffer.js`、`server/index.js`、`server/file-utils.js`、`package.json`、`tools/preview-harness.js`
- 修改内容：把预览区的双缓冲/MathJax 交换渲染逻辑从 `index.html` 拆到独立前端脚本；把文档名、文件夹名、图片名的归一化和校验工具从 `server/index.js` 拆到独立服务端模块；同步更新打包资源和自动预览监听列表。
- 修改说明：继续降低前端和服务端单文件体积，把“预览渲染控制”和“文件规则校验”这两类职责单独归档，后续维护时不用再在一个大文件里同时翻查渲染细节和路径规则。

- 修改文件：`index.html`、`writing-math-rendering.js`、`package.json`、`tools/preview-harness.js`
- 修改内容：把 Markdown 转 HTML 过程里的数学公式预处理、公式片段保护/恢复、图片占位符替换逻辑从 `index.html` 拆到独立前端脚本，并同步更新打包资源和自动预览监听列表。
- 修改说明：把真正影响公式渲染稳定性的转换逻辑从页面主脚本中剥离出来，减少 `index.html` 的复杂度，同时保留原有渲染行为，方便后续继续单独维护公式渲染链路。


- 修改文件：`tools/preview-harness.js`
- 修改内容：自动预览测试器在截图前等待右侧预览区稳定非空，并在最终截图前再次检查数学节点是否仍存在；页面加载前只清空草稿，注入测试 Markdown 时先刷新一次空内容，再写入目标内容并触发 `input` 事件。
- 修改说明：修复测试器偶尔抓到预览双缓冲切换瞬间空白画面的误判，也避免页面加载前的 `localStorage` 内容让编辑器误以为输入没有变化，导致真实可用的渲染结果被记录成 `mathNodeCount: 0`。

- 修改文件：`.cache2/`、`tmpclaude-0a7f-cwd`、`tmpclaude-4bb7-cwd`、`tmpclaude-ae21-cwd`
- 修改内容：删除旧 Electron 分片缓存目录和临时工作目录标记文件。
- 修改说明：这些文件已在忽略规则中，项目源码、桌面打包和自动预览测试都不依赖它们，删除后可由工具按需重新生成。

- 修改文件：`.env.example`、`Dockerfile`、`Dockerfile.admin`、`docker-compose.yml`、`nginx.conf`、`admin-nginx.conf`、`server/Dockerfile`、`server/package.json`、`init-password.js`、`test-functionality.sh`、`README.md`
- 修改内容：删除暂时不再使用的 Docker/Nginx 部署文件、旧部署测试脚本、独立 API 容器依赖清单和 Docker 密码初始化脚本；同步移除 README 中的 Docker 部署说明，改为桌面版启动/打包说明。
- 修改说明：当前项目目标转为桌面版和本地 Electron 使用路径，保留 Docker 文件会增加维护噪音，也容易让后续操作误以为 Docker 部署仍是当前要求。

- 修改文件：`.cache/preview-*`、`.cache/smoke-*`
- 修改内容：清理本轮修改和验证过程中产生的自动预览截图、HTML、日志、输入副本和服务端临时测试数据；保留 `.cache/electron` 与 `.cache/electron-builder` 构建缓存。
- 修改说明：按新规则执行测试数据清理：本轮测试结束且确认不再需要复查截图/日志后，删除测试输出，避免项目目录持续堆积无用缓存。

- 修改文件：`index.html`、`writing-document-api.js`、`package.json`、`tools/preview-harness.js`
- 修改内容：把前端上传图片、加载文件夹、读取文档、保存文档、检查文档是否存在这些 `/api/*` 请求集中到独立脚本，并同步更新打包资源和自动预览监听列表。
- 修改说明：把“怎么请求服务端”和“页面怎么更新状态/弹窗”分开，降低 `index.html` 的维护成本，后续调整接口路径、错误处理或请求参数时可以集中修改。

## 当前 tag：v1.5.3

### 修改文件

- `package.json`
- `README.md`

### 修改内容

- 新增 `npm.cmd test` / `npm.cmd run test:preview` 自动化测试入口。
- 在 README 中补充自动化测试入口说明。
- 修正 README 中管理界面的旧部署说明，改为桌面版和本地服务口径。

### 修改说明

本次修改的原因是对照当前项目规则检查后，发现项目已有自动预览测试器，但缺少最直接的标准测试入口；README 中也残留了旧部署端口和登录说明。修改后，开发者可以直接运行 `npm.cmd test` 做最小回归验证，文档说明也与当前桌面版定位一致。

### 测试情况

- 已执行：`npm.cmd test`，结果通过，自动预览测试完成，`mathNodeCount` 为 22。
- 已执行：服务端 `/api/health` 本地启动检查，结果返回 `200` 和 `{"status":"ok"}`。
- 已执行：`package.json` 测试脚本检查，确认存在 `test` 和 `test:preview`。

### 测试数据清理情况

- 已清理本轮 `.cache/preview-harness-test`、`.cache/preview-harness-data` 和 `.cache/smoke-requirements-final`。
- 保留 `.cache/electron` 与 `.cache/electron-builder`，因为它们是 Electron 构建缓存，不是本轮测试输出。

## 当前 tag：v1.5.3

### 修改文件

- `index.html`
- `admin.html`

### 修改内容

- 移除旧部署模式下的 `8001/8002` 端口切换逻辑。
- 编辑器打开管理页、管理页返回编辑器都改为使用当前同源地址。

### 修改说明

本次修改的原因是项目当前已转为桌面版和本地 Electron 使用路径，不再维护 Docker 双端口部署。旧端口切换逻辑会导致 `desktop.js` 在 `8001` 启动时，编辑器左下角管理入口跳到不存在的 `8002`。修改后，编辑器和管理页始终在同一个本地服务端口下互相跳转。

### 测试情况

- 已执行：`npm.cmd test`，结果通过。
- 已执行：服务端 `/api/health` 本地启动检查，结果通过。
- 已执行：本轮临时 Electron 同源链接检查，确认编辑器管理页地址为当前服务 `/admin.html`，管理页返回编辑器地址为当前服务 `/`。

### 测试数据清理情况

- 已清理本轮 `.cache/assistant-link-check` 和 `.cache/assistant-link-check-data`。
- 自动预览测试与健康检查产生的本轮 `.cache` 输出也已清理。

## 当前 tag：v1.5.3

### 修改文件

- `tools/preview-harness.js`
- `tools/api-smoke-test.js`
- `package.json`
- `server/index.js`
- `server/file-utils.js`
- `README.md`

### 修改内容

- 强化预览测试器：渲染超时、预览 HTML 为空、数学节点为 0 时会直接失败，并让 Electron 失败时返回非 0 退出码。
- 将默认预览测试改为自动打开并关闭可见 Electron 窗口，避免隐藏窗口在 Windows 上偶发渲染节流导致空预览。
- 新增 `npm.cmd run test:api`，覆盖健康检查、文件夹、文档保存/读取/列表/重命名/移动/复制/删除、图片上传和读取。
- 将 `npm.cmd test` 扩展为依次执行 `test:preview` 和 `test:api`。
- 修复后端文档复制接口：避免 Windows/Node `fs.cpSync` 在中文“副本”路径上生成乱码目录，改为项目内部递归复制函数。
- 修正复制文档名称后缀为可读的 `副本`，并在复制后重新识别主 Markdown 文件再改名。
- 更新 README 的自动化测试说明，明确标准测试、预览测试和 API 测试入口。

### 修改说明

本次修改的原因是对当前项目执行全面测试时发现两个问题：第一，预览测试曾经在失败时仍可能让 `npm.cmd test` 返回成功；第二，API 冒烟测试暴露 `/api/documents/copy` 在复制到中文“副本”路径时会创建乱码目录并返回 500。修改后，自动化测试能真正拦截预览渲染失败，后端文档复制、移动、图片上传等核心接口也有了标准回归入口。

### 测试情况

- 已执行：全项目主要 JavaScript 文件 `node --check`，结果通过，共检查 16 个文件。
- 已执行：`npm.cmd run test:api`，结果通过，覆盖健康检查、文件夹、文档、图片上传读取、重命名、移动、复制、删除。
- 已执行：`npm.cmd test`，结果通过，预览测试 `mathNodeCount` 为 22，API 冒烟测试通过。
- 已执行：`npm.cmd run build:quick`，结果通过，已生成 `dist-electron\win-unpacked\Writing.exe`。

### 测试数据清理情况

- 已清理本轮生成的 `.cache/api-debug-copy`、`.cache/smoke-full-api`、`.cache/preview-harness-visible`、`.cache/preview-harness-data`、`.cache/preview-harness-test`。
- `test:api` 通过后自动清理 `.cache/api-smoke-test`，最终确认 `.cache` 下仅保留 `.cache/electron` 和 `.cache/electron-builder` 构建缓存。

## 当前 tag：v1.5.3

### 修改文件

- `tools/ui-click-smoke-test.js`
- `package.json`
- `README.md`
- `UNTAGGED_CHANGES.md`

### 修改内容

- 新增 `npm.cmd run test:ui`，用 Electron 自动控制真实应用窗口，按用户路径点击编辑器和管理页。
- 新增 `npm.cmd run test:full`，串联 `npm.cmd test`、`npm.cmd run test:ui` 和 `npm.cmd run build:quick`。
- UI 点击测试覆盖帮助面板、主题切换、编辑器输入、公式预览、另存为、管理页打开、搜索、新建文件夹、勾选文档、复制粘贴、打开文档、保存当前文档、删除文档和删除文件夹。
- README 补充 `test:ui` 和 `test:full` 的 PowerShell 使用命令。

### 修改说明

本次修改的原因是全面测试不应只停留在 API 和渲染脚本层面，还需要覆盖真实界面点击路径。修改后，项目具备更接近手动验收的自动化 UI 点击测试入口，后续可以用 `npm.cmd run test:full` 做发布前完整验证。

### 测试情况

- 已执行：`node --check .\tools\ui-click-smoke-test.js`，结果通过。
- 已执行：`npm.cmd run test:ui`，结果通过。
- 已执行：`npm.cmd run test:full`，结果通过，包含预览测试、API 测试、真实 UI 点击测试和快速构建。

### 测试数据清理情况

- `test:ui` 通过后已自动清理 `.cache/ui-click-smoke-data` 和 `.cache/ui-click-smoke-artifacts`。
- 已清理 `test:full` 生成的 `.cache/preview-harness-data` 和 `.cache/preview-harness-test`。
- 当前 `.cache` 下仅保留 `.cache/electron` 和 `.cache/electron-builder` 构建缓存。

## 当前 tag：v1.5.3

### 修改文件

- `writing-math-rendering.js`
- `test-fixtures/preview-math-sample.md`
- `UNTAGGED_CHANGES.md`

### 修改内容

- 新增宽松数学分隔符归一化逻辑，让单独成行的 `[` / `]` 数学块在内容像公式时自动转换为 MathJax 可识别的 `\[` / `\]`。
- 新增普通括号内数学片段识别，让 `(\mu(x))`、`(P(x))`、`(e^{rx})`、`(y=e^{rx})` 这类笔记式写法自动转换为行内公式。
- 保留已有 `$$`、`\[`、`\]`、`\(`、`\)` 写法，不重复转换已经正确标记的公式。
- 跳过 Markdown 代码块，避免把代码示例里的中括号或括号误判为公式。
- 在预览测试样本中加入用户给出的“一阶线性方程”类宽松公式写法，作为后续回归测试样本。

### 修改说明

本次修改的原因是用户粘贴的数学笔记不一定使用标准 `$$` 或 `\[` `\]` 分隔符，而是经常使用单独的 `[` / `]` 表示块公式，并用普通括号包住行内公式。修改后，应用会在渲染前做保守归一化：只有内容明显像数学表达式时才转换，普通中文括号说明不会被强制转成公式。

### 测试情况

- 已执行：`node --check .\writing-math-rendering.js`，结果通过。
- 已执行：`npm.cmd run test:preview`，结果通过，`mathNodeCount` 为 33。
- 已执行：`npm.cmd test`，结果通过，包含预览渲染测试和 API 冒烟测试。

### 测试数据清理情况

- 已清理本轮生成的 `.cache/preview-harness-data` 和 `.cache/preview-harness-test`。
- 已清理之前中断 UI/PDF 验证残留的 `.cache/ui-click-smoke-artifacts` 和 `.cache/ui-click-smoke-data`。
- 当前 `.cache` 下仅保留 `.cache/electron` 和 `.cache/electron-builder` 构建缓存。

## 当前 tag：v1.5.3

### 修改文件

- `writing-math-rendering.js`
- `tools/preview-harness.js`
- `test-fixtures/preview-math-sample.md`
- `UNTAGGED_CHANGES.md`

### 修改内容

- 放宽宽松数学识别规则：允许公式内部包含少量中文，例如 `D_{\mathbf v方向}f(P)`。
- 新增宽松公式块正文整理：删除块公式内部空行，并把单独一行 `===...` 归一成单个等号，避免这类笔记式分隔线破坏 MathJax 渲染。
- 扩展预览测试器的数学等待判断，让原始输入只包含普通 `[` / `]` 和普通括号公式时，也会等待 MathJax 完成渲染。
- 修复预览回归样本里的中文问号内容，并加入方向导数速算公式样本。

### 修改说明

本次修改的原因是用户提供的新样本中包含 `\mathbf v方向` 这种“公式内夹中文”的写法，并且用一整行 `===================` 表示等号关系。原来的保守规则会因为中文字符跳过整个公式块，导致该块仍按普通文本显示。修改后，这类内容会被转换为标准 MathJax 公式块，并将长等号线整理为正常等号。

### 测试情况

- 已执行：`node --check .\writing-math-rendering.js`，结果通过。
- 已执行：`node --check .\tools\preview-harness.js`，结果通过。
- 已执行：使用用户方向导数样本文档运行 `npm.cmd run preview:harness -- --headless --file .\.cache\assistant-render-test\direction-derivative.md --output-dir .\.cache\assistant-render-test --timeout 30000`，结果通过，`mathNodeCount` 为 7，未发现 MathJax 错误标记。
- 已执行：`npm.cmd run test:preview`，结果通过，`mathNodeCount` 为 36。
- 已执行：`npm.cmd test`，结果通过，包含预览渲染测试和 API 冒烟测试。

### 测试数据清理情况

- 已清理本轮生成的 `.cache/assistant-render-test`、`.cache/preview-harness-data`、`.cache/preview-harness-test`。
- 已清理刚才中断 UI/PDF 测试残留的 `.cache/ui-click-smoke-artifacts` 和 `.cache/ui-click-smoke-data`。
- 当前 `.cache` 下仅保留 `.cache/electron` 和 `.cache/electron-builder` 构建缓存。

### 补充构建验证

- 已执行：`npm.cmd run build:quick`，结果失败，原因是 `dist-electron\win-unpacked\icudtl.dat` 被正在运行的 `Writing.exe` 占用。
- 已检查：当前存在多个 `D:\Projects\writing\dist-electron\win-unpacked\Writing.exe` 进程。为避免关闭用户正在使用的程序，本轮未强制结束这些进程。
- 已执行：`npx.cmd electron-builder --win dir --config.win.signAndEditExecutable=false --config.electronDist=node_modules/electron/dist --config.directories.output=.cache/build-quick-test`，结果通过，说明新版源码可以正常打包。
- 已清理：临时构建输出 `.cache/build-quick-test`。

## 当前 tag：v1.5.3

### 修改文件

- `index.html`
- `electron/main.js`
- `electron/pdf-export.js`
- `tools/ui-click-smoke-test.js`
- `tools/ui-click-preload.js`
- `UNTAGGED_CHANGES.md`

### 修改内容

- 将 PDF 生成逻辑从 `electron/main.js` 拆分到 `electron/pdf-export.js`，正式桌面端和 UI 自动测试共用同一套 `printToPDF` 逻辑。
- 新增 `tools/ui-click-preload.js`，让 UI 自动测试通过 `contextBridge` 暴露 `WritingDesktop.exportPdf`，避免测试窗口因为缺少桌面桥接而回退到系统打印窗口。
- 调整 UI 点击测试：PDF 点击后直接等待真实 PDF 文件生成，并增加 Windows 打印窗口 watchdog；如果又出现 `Electron - 打印` 这类系统打印窗口，测试会自动记录并失败，不再依赖人工截图发现。
- 强化打印 CSS：系统打印时只显示右侧 `#wmd-preview` 预览区，隐藏左侧编辑区、按钮、帮助面板和弹窗。
- 统一 `Ctrl+P` 行为，让它始终打印右侧预览区；PDF 导出按钮在桌面环境下走静默导出，普通浏览器环境才走系统打印。
- 给 UI 测试环境增加缺少桌面 PDF 导出接口时的保护，避免自动测试再次打开系统打印窗口卡住。

### 修改说明

本次修改的原因是自动 UI 测试窗口不是通过正式 `electron/main.js` 启动，页面里没有稳定的 `WritingDesktop.exportPdf` 桥接，点击 PDF 图标时会 fallback 到 `window.print()` 并弹出系统打印窗口。修改后，UI 自动测试使用 preload + IPC 模拟正式桌面桥接，并且自动检测系统打印窗口。正式应用导出 PDF 时仍使用 Electron `printToPDF` 生成 PDF；如果用户手动使用系统打印或普通浏览器环境，也会只打印右侧渲染预览区。

### 测试情况

- 已执行：`node --check .\tools\ui-click-preload.js`，结果通过。
- 已执行：`node --check .\tools\ui-click-smoke-test.js`，结果通过。
- 已执行：`node --check .\electron\pdf-export.js`，结果通过。
- 已执行：`node --check .\electron\main.js`，结果通过。
- 已执行：`npm.cmd run test:ui`，结果通过；PDF 点击路径生成 `ui-click-export.pdf`，大小 54356 字节，没有弹出系统打印窗口。
- 已执行：`npm.cmd run test:ui -- --keep-output`，PDF 生成成功，随后保留输出模式下后续删除测试文档的 UI 定位失败；该失败发生在 PDF 验证之后，未影响 PDF 生成结论。
- 已执行：对保留的测试 PDF 使用 `pypdf` 提取文本，确认 1 页 PDF 不包含左侧编辑器原始源码标记 `# UI Click Smoke`、`\[`、`\]`、`a^2+b^2=c^2`，内容来自右侧预览区。
- 已执行：`npm.cmd test`，结果通过，包含预览渲染测试和 API 冒烟测试。
- 已执行：`npx.cmd electron-builder --win dir --config.win.signAndEditExecutable=false --config.electronDist=node_modules/electron/dist --config.directories.output=.cache/build-quick-test`，结果通过，说明当前源码可以正常打包。

### 测试数据清理情况

- 已清理本轮生成的 `.cache/ui-click-smoke-data`、`.cache/ui-click-smoke-artifacts`、`.cache/preview-harness-data`、`.cache/preview-harness-test`、`.cache/build-quick-test`。
- 当前 `.cache` 下仅保留 `.cache/electron` 和 `.cache/electron-builder` 构建缓存。

### 补充默认构建验证

- 第一次执行 `npm.cmd run build:quick` 时，`dist-electron\win-unpacked\Writing.exe` 被 Windows 临时占用，返回 `EBUSY`。
- 已检查未发现仍在运行的 `Writing.exe` 进程；等待 5 秒后重试。
- 第二次执行 `npm.cmd run build:quick`，结果通过，已更新 `dist-electron\win-unpacked\Writing.exe`。

## 当前 tag：v1.5.3

### 修改文件

- `writing-math-rendering.js`
- `tools/preview-harness.js`
- `test-fixtures/preview-math-sample.md`
- `UNTAGGED_CHANGES.md`

### 修改内容

- 支持带 Markdown 引用前缀的宽松公式块，例如 `> [`、`> ]` 包住的公式内容。
- 在渲染前会去掉引用块公式正文行首的 `>`，避免 Markdown 把公式正文当作普通引用文本处理。
- 保留引用块本身的蓝色引用样式，但引用块内部的公式会正常进入 MathJax 渲染。
- 扩展预览测试器的数学判断，让带 `>` 的宽松公式块也会等待 MathJax 完成渲染。
- 在预览回归样本中加入方向导数引用块公式样本，覆盖 `x_0`、`y_0`、分式、极限和长等号线写法。

### 修改说明

本次修改的原因是用户从回答或笔记中复制内容时，整段内容经常带有 `>` 引用标记。原规则只识别普通单独成行的 `[` / `]`，没有识别 `> [` / `> ]`，导致公式没有被保护，Markdown 会先处理下标和文本，右侧显示出异常的 LaTeX 源码。修改后，蓝色引用框仍然表示 Markdown 引用块，但公式部分会正确渲染成数学公式。

### 测试情况

- 已执行：`node --check .\writing-math-rendering.js`，结果通过。
- 已执行：`node --check .\tools\preview-harness.js`，结果通过。
- 已执行：使用用户截图同类引用块公式运行 `npm.cmd run preview:harness -- --headless --file .\.cache\blockquote-math-test\blockquote-math.md --output-dir .\.cache\blockquote-math-test --timeout 30000`，结果通过，`mathNodeCount` 为 7，未发现 MathJax 错误标记。
- 已执行：`npm.cmd run test:preview`，结果通过，`mathNodeCount` 为 43。
- 已执行：`npm.cmd test`，结果通过，包含预览渲染测试和 API 冒烟测试。
- 已执行：`npx.cmd electron-builder --win dir --config.win.signAndEditExecutable=false --config.electronDist=node_modules/electron/dist --config.directories.output=.cache/build-quick-test`，结果通过。
- 用户关闭正在运行的 `Writing.exe` 后，已执行：`npm.cmd run build:quick`，结果通过，已更新 `dist-electron\win-unpacked\Writing.exe`。

### 测试数据清理情况

- 已清理本轮生成的 `.cache/blockquote-math-test`、`.cache/preview-harness-data`、`.cache/preview-harness-test`、`.cache/build-quick-test`。
- 当前 `.cache` 下仅保留 `.cache/electron` 和 `.cache/electron-builder` 构建缓存。

## 当前 tag：v1.5.3

### 修改文件

- `index.html`
- `package.json`
- `README.md`
- `tools/preview-harness.js`
- `vendor/README.md`
- `vendor/mathjax-2.7.1/**`
- `vendor/jquery-1.12.4/**`
- `vendor/html2canvas-1.4.1/**`
- `UNTAGGED_CHANGES.md`

### 修改内容

- 将编辑器页面中的 MathJax、jQuery、html2canvas 从外部 CDN 引用改为项目本地 `vendor` 目录引用。
- 移除页面底部的 Google Analytics 统计脚本，避免桌面版因统计代码主动访问 Google。
- 新增本地第三方前端运行资源：MathJax 2.7.1、jQuery 1.12.4、html2canvas 1.4.1，并保留对应许可证文件。
- 在 `package.json` 的 `pkg.assets` 和 `electron-builder` `files` 中加入 `vendor/**/*`，确保开发运行、目录版打包和便携 EXE 打包都能带上离线资源。
- 扩展预览测试器：测试时拦截外部网络请求，只允许访问本机服务和 `data:` / `blob:` 等本地资源；如果以后误引入 CDN，预览测试会失败。
- README 补充离线运行说明，明确数学公式渲染、基础编辑、长图导出不再依赖外部 CDN。

### 修改说明

本次修改的原因是项目定位为本地桌面版和离线使用，但 `index.html` 仍从 CDN 加载 MathJax、jQuery、html2canvas，并保留 Google Analytics。改完后，核心前端依赖都从项目本地加载，断网时仍可进入编辑器、渲染数学公式并执行基础编辑流程。新增 `vendor` 目录约 38.1 MB，其中主要体积来自 MathJax 的本地字体、配置、渲染引擎和扩展。

### 测试情况

- 已执行：`node --check .\tools\preview-harness.js`，结果通过。
- 已执行：`node -e "JSON.parse(require('fs').readFileSync('package.json','utf8')); console.log('package.json ok')"`，结果通过。
- 已执行：非 `vendor` 目录 CDN/Google 统计关键字检查，未发现 `cdnjs`、`ajax.googleapis`、`googletagmanager`、`google-analytics`、`gtag(` 等引用。
- 已执行：本地资源文件存在性检查，确认 `vendor/mathjax-2.7.1/MathJax.js`、MathJax 字体、`jquery.min.js`、`html2canvas.min.js` 存在。
- 已执行：`npm.cmd test`，结果通过；预览测试 `mathNodeCount` 为 43，日志显示 MathJax 字体从 `127.0.0.1/.../vendor/mathjax-2.7.1/...` 加载；API 冒烟测试通过。
- 已执行：`npm.cmd run test:ui`，结果通过，覆盖帮助面板、主题切换、编辑器输入、数学公式预览、另存为、PDF 导出、打开管理页、搜索、新建文件夹、复制粘贴、打开文档、保存当前文档、删除文档和删除文件夹。
- 已执行：`.\node_modules\.bin\electron.cmd .\.cache\image-export-smoke-test.js`，结果通过；通过 `Ctrl+Shift+E` 触发长图导出，确认本地 `html2canvas` 可生成 PNG data URL，未出现导出错误提示。
- 已执行：`npm.cmd run build:quick`，结果通过。
- 已执行：检查 `dist-electron\win-unpacked\resources\app.asar`，确认打包产物包含本地 `MathJax.js`、`jquery.min.js`、`html2canvas.min.js`。

### 测试数据清理情况

- 已清理本轮生成的 `.cache/offline-vendor-source`、`.cache/offline-vendor-extract`、`.cache/preview-harness-data`、`.cache/preview-harness-test`。
- 已清理本轮临时长图导出测试脚本 `.cache/image-export-smoke-test.js`；`.cache/image-export-smoke-data` 已由测试脚本通过后自动清理。
- `test:api` 和 `test:ui` 通过后已自动清理 `.cache/api-smoke-test`、`.cache/ui-click-smoke-data`、`.cache/ui-click-smoke-artifacts`。
- 当前 `.cache` 下仅保留 `.cache/electron` 和 `.cache/electron-builder` 构建缓存。

## 当前 tag：v1.5.3

### 修改文件

- `writing-math-rendering.js`
- `tools/preview-harness.js`
- `README.md`
- `UNTAGGED_CHANGES.md`

### 修改内容

- 修复宽松括号公式归一化规则：遇到已经标准写成 `\(...\)` 或 `$...$` 的行内公式时，不再进入公式内部二次转换普通括号。
- 修复由二次转换导致的局部 MathJax 红色错误，例如标准行内公式里的 `e^x(1+\sin x)` 不会再被改成嵌套的 `\(...\)`。
- 预览测试新增 MathJax 红色文本检测：如果公式内部出现红色错误片段，会直接失败并记录样本。
- 预览测试的完整预览截图改为 2 倍清晰度，并自动按纵向切成多个高清小图块，输出到 `preview-tiles`，方便逐块查看细节。
- 预览截图按真实内容底部裁剪，避免生成大量空白切片。
- README 补充预览测试会生成完整图、分块图，并检查局部公式错误等说明。

### 修改说明

本次修改的原因是整张长图缩小查看会漏掉公式内部的局部错误。实际排查发现，之前的宽松括号规则会误进入已经标准标记的行内公式内部，把普通括号二次转换成新的行内公式分隔符，导致 MathJax 在局部位置用红色显示错误片段。修改后，标准公式会先被跳过，不会被宽松规则二次处理；测试器也会自动检查 MathJax 内部红色输出，并生成高清切片，降低人工漏看细节的风险。

### 测试情况

- 已执行：`node --check .\writing-math-rendering.js`，结果通过。
- 已执行：`node --check .\tools\preview-harness.js`，结果通过。
- 已执行：`node --check .\writing-editor-app.js`，结果通过。
- 已执行：`node --check .\writing-admin-app.js`，结果通过。
- 已执行：`npm.cmd run test:preview`，结果通过；输出 4 张高清预览切片，质量检查结果为 `missingTextSnippetCount=0`、`expectedMathSegmentCount=28`、`mathScriptCount=28`、`mathErrorCount=0`、`unresolvedPlaceholderCount=0`、`rawTexCommandCount=0`、`looseDelimiterLeakCount=0`、`mathRedTextCount=0`。
- 已人工查看 `preview-tile-01.png` 到 `preview-tile-04.png`，确认第 1 到第 5 节内容均可见，积分公式中原先容易出现红色错误的 `e^x(1+\sin x)` 已正常渲染，引用块公式也正常。
- 已执行：`npm.cmd test`，结果通过，包含增强预览测试和 API 冒烟测试。
- 第一次执行 `npm.cmd run test:ui` 时，最后清理阶段偶发未找到 `button[data-action="delete"][data-name="ui-click-smoke.md"]`，前面的编辑器、PDF、管理页、复制粘贴和保存路径均已通过；随后重跑。
- 第二次执行：`npm.cmd run test:ui`，结果通过，覆盖帮助面板、主题切换、编辑器输入、数学公式预览、另存为、PDF 导出、打开管理页、搜索、新建文件夹、复制粘贴、打开文档、保存当前文档、删除文档和删除文件夹。
- 已执行：`npm.cmd run build:quick`，结果通过。
- 已执行：检查 `dist-electron\win-unpacked\resources\app.asar`，确认包含运行所需的 `writing-math-rendering.js`、`writing-editor-app.js`、`writing-admin-app.js`。

### 测试数据清理情况

- 已清理本轮生成的 `.cache/preview-harness-data` 和 `.cache/preview-harness-test`，包括完整预览图、高清切片、HTML、日志和输入副本。
- `test:api` 和第二次 `test:ui` 通过后已自动清理 `.cache/api-smoke-test`、`.cache/ui-click-smoke-data`、`.cache/ui-click-smoke-artifacts`。
- 当前 `.cache` 下仅保留 `.cache/electron` 和 `.cache/electron-builder` 构建缓存。

## 当前 tag：v1.5.3

### 修改文件

- `index.html`
- `admin.html`
- `writing-editor-app.js`
- `writing-admin-app.js`
- `package.json`
- `README.md`
- `tools/preview-harness.js`
- `UNTAGGED_CHANGES.md`

### 修改内容

- 将 `index.html` 中的大段编辑器内联脚本拆到 `writing-editor-app.js`。
- 将 `admin.html` 中的大段管理页内联脚本拆到 `writing-admin-app.js`。
- 更新 `package.json` 的 `pkg.assets` 和 `electron-builder` `files`，确保新拆出的脚本会进入 EXE/目录版打包产物。
- 更新预览测试监听列表，`preview:harness:watch` 会监听 `writing-editor-app.js`。
- 增强预览测试质量检查：完整渲染后检查正文片段覆盖、预计数学段数量、实际 MathJax 脚本数量、MathJax 错误节点、未恢复占位符、裸露 TeX 命令和残留宽松公式分隔符。
- 预览测试除视口截图 `preview.png` 外，新增完整右侧预览长图 `preview-full.png`，便于人工从头到尾查看整篇渲染结果。
- README 补充主要文件结构说明，明确页面、编辑器逻辑、管理页逻辑、数学渲染、预览缓冲、API、服务端、Electron 和测试工具的职责。

### 修改说明

本次修改的原因是 `index.html` 和 `admin.html` 仍然包含大量业务脚本，后续维护时不容易定位问题；同时原预览测试主要判断 MathJax 节点数量，无法很好发现“多数公式成功但少数公式漏渲染”的情况。修改后，页面文件主要保留结构和样式，业务逻辑进入独立脚本；预览测试会对整篇渲染结果做更细的自动检查，并输出完整预览长图用于人工核对。

本轮修改过程中，第一次给完整预览长图添加 base64 解码时写错了正则转义，导致 `tools/preview-harness.js` 第 657 行出现 `SyntaxError: Invalid regular expression flags`。已修正为字符串前缀替换，并结束残留的 `preview-harness` Electron 测试进程；该错误只影响测试脚本启动，不涉及用户文档和项目数据。

### 测试情况

- 已执行：`node --check .\tools\preview-harness.js`，结果通过。
- 已执行：`node --check .\writing-editor-app.js`，结果通过。
- 已执行：`node --check .\writing-admin-app.js`，结果通过。
- 已执行：`node -e "JSON.parse(require('fs').readFileSync('package.json','utf8')); console.log('package.json ok')"`，结果通过。
- 已执行：`npm.cmd test`，结果通过；增强预览检查显示 `requiredTextSnippetCount=19`、`missingTextSnippetCount=0`、`expectedMathSegmentCount=28`、`mathScriptCount=28`、`mathErrorCount=0`、`unresolvedPlaceholderCount=0`、`rawTexCommandCount=0`、`looseDelimiterLeakCount=0`；API 冒烟测试通过。
- 已执行：人工查看 `preview-full.png` 完整预览长图，确认第 1 到第 5 节内容均可见，引用块公式正常渲染，未发现明显裸露公式源码。
- 已执行：`npm.cmd run test:ui`，结果通过，覆盖帮助面板、主题切换、编辑器输入、数学公式预览、另存为、PDF 导出、打开管理页、搜索、新建文件夹、复制粘贴、打开文档、保存当前文档、删除文档和删除文件夹。
- 已执行：`npm.cmd run build:quick`，结果通过。
- 已执行：检查 `dist-electron\win-unpacked\resources\app.asar`，确认包含 `writing-editor-app.js`、`writing-admin-app.js` 和本地离线库文件。

### 测试数据清理情况

- 已清理本轮生成的 `.cache/preview-harness-data` 和 `.cache/preview-harness-test`。
- `test:api` 和 `test:ui` 通过后已自动清理 `.cache/api-smoke-test`、`.cache/ui-click-smoke-data`、`.cache/ui-click-smoke-artifacts`。
- 当前 `.cache` 下仅保留 `.cache/electron` 和 `.cache/electron-builder` 构建缓存。

## 当前 tag：v1.5.3

### 修改文件

- `package.json`
- `tools/preview-harness.js`
- `tools/ui-click-smoke-test.js`
- `test-fixtures/preview-math-sample.md`
- `UNTAGGED_CHANGES.md`

### 修改内容

- 将 `test:preview` 默认改为带 `--headless` 参数运行，测试时不再把预览窗口显示到用户屏幕上。
- 将预览测试窗口从“完全隐藏”改为“离屏显示”：窗口放到屏幕外并隐藏任务栏入口，让 Chromium 正常绘制完整页面，同时不占用桌面。
- 将 UI 点击冒烟测试也改为默认离屏运行；如果以后需要肉眼调试，可以额外传 `--show-window` 显示窗口。
- 在预览回归样本中加入标准行内公式内部普通括号的用例，覆盖 `e^x(1+\sin x)` 这类局部小公式错误。
- 继续保留预览测试的完整截图、高清分块截图、正文覆盖、公式数量、MathJax 错误、红色局部错误、裸露 TeX 和外部网络请求检查。

### 修改说明

本次修改的原因是自动测试不能每次占住用户屏幕，同时又不能因为完全隐藏窗口导致 Chromium 不绘制页面。之前直接隐藏 Electron 窗口时，预览测试读到 `htmlLength=0`、`mathNodeCount=0`，说明页面没有真实渲染完成。改成离屏窗口后，测试仍然执行真实页面加载、公式渲染、截图和点击，只是不出现在当前桌面上。这样以后不需要每次依赖人工放大检查，测试会先自动检查小范围公式错误，并留下分块图方便定位。

### 测试情况

- 已执行：`node --check .\tools\preview-harness.js`，结果通过。
- 已执行：`node --check .\tools\ui-click-smoke-test.js`，结果通过。
- 已执行：`node --check .\writing-math-rendering.js`，结果通过。
- 已执行：`node -e "JSON.parse(require('fs').readFileSync('package.json','utf8')); console.log('package.json ok')"`，结果通过。
- 已执行：`npm.cmd run test:preview`，结果通过；后台离屏生成完整预览图和 4 张高清切片，质量检查为 `requiredTextSnippetCount=22`、`missingTextSnippetCount=0`、`expectedMathSegmentCount=29`、`mathScriptCount=29`、`mathErrorCount=0`、`unresolvedPlaceholderCount=0`、`rawTexCommandCount=0`、`looseDelimiterLeakCount=0`、`mathRedTextCount=0`。
- 已执行：`npm.cmd test`，结果通过；包含后台预览回归测试和 API 冒烟测试。
- 已执行：`npm.cmd run test:ui`，结果通过；UI 测试在离屏窗口中完成帮助面板、主题切换、编辑器输入、数学公式预览、另存为、PDF 导出、打开管理页、搜索、新建文件夹、复制粘贴、打开文档、保存当前文档、删除文档和删除文件夹。
- 已执行：`npm.cmd run build:quick`，结果通过。
- 已执行：进程检查，未发现残留的 `electron`、`Writing` 或业务 `node` 测试进程；只看到 Codex 自身的 `node_repl` 进程。

### 测试数据清理情况

- 已清理本轮生成的 `.cache/preview-harness-data` 和 `.cache/preview-harness-test`，包括完整预览图、高清切片、HTML、日志和输入副本。
- `test:api` 和 `test:ui` 通过后已自动清理 `.cache/api-smoke-test`、`.cache/ui-click-smoke-data`、`.cache/ui-click-smoke-artifacts`。
- 当前 `.cache` 下仅保留 `.cache/electron` 和 `.cache/electron-builder` 构建缓存；`dist-electron` 是快速构建输出，未作为测试临时数据删除。

## 当前 tag：v1.5.3

### 修改文件

- `writing-math-rendering.js`
- `tools/rendering-logic-test.js`
- `test-fixtures/preview-math-sample.md`
- `UNTAGGED_CHANGES.md`

### 修改内容

- 在独立渲染模块 `writing-math-rendering.js` 中新增残缺行内公式修复逻辑：当 OCR 内容出现 `\(` 开头、缺少结尾 `\)`，并且内部还有未闭合的 TeX 花括号时，会在渲染前补齐缺失的 `}` 和 `\)`。
- 修复用户反馈的第 4 题示例：`\(\int_{-2}^{-1} e^{-x^{3}} dx \underline{\qquad ...` 现在会被归一化为完整公式，避免右侧预览直接露出 `\int`、`\underline` 等源码。
- 修复规则只对“看起来确实像数学公式”的内容生效；普通文字里的残缺 `\(` 不会被强行转成公式，避免误伤正文。
- 在 `tools/rendering-logic-test.js` 中新增回归测试，覆盖残缺 `\underline{...` 自动闭合，以及普通残缺文本不自动转公式两个场景。
- 在 `test-fixtures/preview-math-sample.md` 中加入残缺 OCR 行内公式样本，让后台预览测试以后能持续检查这类问题。

### 修改说明

这次问题的根因不是 MathJax 不能渲染积分，而是原始 OCR/Markdown 里公式没有写完整：开头有 `\(`，中间又有 `\underline{`，但末尾缺少右花括号 `}` 和行内公式结束符 `\)`。原来的渲染保护逻辑只保护成对出现的公式分隔符，所以这段没有被交给 MathJax，而是作为普通文字显示出来。

现在修复逻辑放在 `writing-math-rendering.js` 这个独立渲染规则文件里，后续类似“公式残缺、OCR 分隔符异常、特殊公式写法兼容”等规则都可以继续集中放到这里维护，不需要再把规则散落到 `index.html` 或主编辑器脚本里。

### 测试情况

- 已执行：`npm.cmd run test:rendering`，结果通过；新增残缺行内公式回归用例后共覆盖 24 个渲染逻辑用例。
- 已执行：`npm.cmd run test:preview`，结果通过；后台离屏渲染预览样本，质量统计为 `expectedMathSegmentCount=31`、`mathScriptCount=31`、`mathErrorCount=0`、`rawTexCommandCount=0`、`looseDelimiterLeakCount=0`、`mathRedTextCount=0`。
- 已执行：针对用户提供的 `result_raw.md` 运行后台预览验证，结果通过；质量统计为 `expectedMathSegmentCount=3386`、`mathScriptCount=3386`、`missingTextSnippetCount=0`、`mathErrorCount=0`、`rawTexCommandCount=0`、`looseDelimiterLeakCount=0`、`brokenImageCount=0`、`mathRedTextCount=0`、`renderedImageCount=29`。
- 已人工查看本轮生成的 5 张高清预览切片，确认新增的残缺积分加下划线空白已经正常渲染，没有裸露 TeX 源码。
- 已执行：`node --check .\writing-math-rendering.js` 和 `node --check .\tools\rendering-logic-test.js`，结果通过。
- 已尝试执行：`npm.cmd run build:quick`，当前失败原因是 `dist-electron\win-unpacked\Writing.exe` 仍在运行，导致 `icudtl.dat` 被占用，暂时无法覆盖当前 exe 目录。

### 测试数据清理情况

- 已清理本轮生成的 `.cache\preview-harness-test`、`.cache\preview-harness-result-raw` 和 `.cache\preview-harness-data`。
- 本轮没有删除用户原始 `result_raw.md`，也没有删除项目源码、配置文件、真实数据或旧的打包产物。
- 当前仍保留正在运行的 `dist-electron\win-unpacked\Writing.exe`，因为可能包含用户当前打开的窗口内容，未在未确认的情况下强制关闭。

## 当前 tag：v1.5.3

### 修改文件

- `Markdown.Sanitizer.js`
- `writing-math-rendering.js`
- `writing-editor-app.js`
- `electron/external-file.js`
- `server/index.js`
- `tools/preview-harness.js`
- `tools/rendering-logic-test.js`
- `UNTAGGED_CHANGES.md`

### 修改内容

- 修复 OCR/转换结果中带空格的 `$ ... $` 行内公式被误判为普通文本的问题。
- 修复 OCR 把公式行内换行符拆成 `\ $` 时导致公式被截断的问题，并调整处理顺序，避免 `\left(` / `\right)` 被二次改坏。
- 修复普通填空下划线 `___` 被 Markdown 解释成粗斜体的问题，渲染前会在非代码、非公式文本里转义连续下划线。
- 新增窄范围 OCR 修复：兼容 `+ $ \pi $b > $ a...` 这类符号公式被错误拆成多个美元片段的情况。
- 扩展 HTML 清洗器：允许保留安全的 OCR 原始表格、居中图片容器和相对图片标签，同时剥离 `style`、`border`、`onerror` 等危险或展示噪声属性。
- 外部 Markdown 文件打开时会根据相对图片引用自动选择可用的图片基准目录；对本次样本中的 `final/result_raw.md`，会优先找到上一级 `images` 目录。
- 新增本地 `/external-assets` 图片读取入口，用于让 `http://127.0.0.1` 页面安全读取外部 Markdown 附带的本机图片。
- 增强后台预览测试器：检查缺失文本时会把原始 HTML 转成可见文本，忽略 MathJax 隐藏预览文本，并新增图片数量、坏链、裸 TeX 上下文、完整预览切片等诊断。
- 修复超长完整预览图超过 Chromium `toDataURL` 能力时写出 3 字节无效 PNG 的问题；现在会跳过无效完整图，但仍保存分片截图。
- 补充渲染回归测试，覆盖 OCR 空格美元公式、HTML 表格/图片、外部相对图片、填空下划线、函数导数公式、拆裂 `\pi` 片段等场景。

### 修改说明

本次修改的原因是用户提供的 `D:\Projects\pdf-ai-pipeline\results\20260427_184426_【合集】1987-2026年考研数学二纯真题版\final\result_raw.md` 在项目里无法完整渲染。定位后发现不是单一原因：一部分是项目渲染规则太严格或处理顺序不对，一部分是 OCR/转换结果里有原始 HTML 表格、相对图片和被拆坏的 LaTeX 片段。

修改后，项目能兼容这类真实 OCR Markdown：公式不会因为 `$ ... $` 内侧空格、`\ $` 断裂、连续下划线或局部 `\pi` 断裂而漏渲染；原始 HTML 表格和图片会保留下来；用 EXE 打开外部 Markdown 文件时，相关图片会通过本地服务读取。需要注意：如果只是把 Markdown 内容复制粘贴进编辑器，程序无法知道原始文件所在目录，因此相对图片路径仍然缺少定位依据；推荐直接用 EXE 打开整份 `.md` 文件。

### 测试情况

- 已执行：`node --check .\Markdown.Sanitizer.js`，结果通过。
- 已执行：`node --check .\writing-math-rendering.js`，结果通过。
- 已执行：`node --check .\writing-editor-app.js`，结果通过。
- 已执行：`node --check .\electron\external-file.js`，结果通过。
- 已执行：`node --check .\server\index.js`，结果通过。
- 已执行：`node --check .\tools\preview-harness.js`，结果通过。
- 已执行：`npm.cmd run test:rendering`，结果通过，覆盖 22 个渲染边界用例。
- 已执行：针对用户提供的 `result_raw.md` 运行后台预览测试，结果通过；质量统计为 `missingTextSnippetCount=0`、`expectedMathSegmentCount=3385`、`mathScriptCount=3385`、`mathErrorCount=0`、`rawTexCommandCount=0`、`sourceImageRefCount=29`、`renderedImageCount=29`、`brokenImageCount=0`。
- 已执行：`npm.cmd test`，结果通过；包含渲染规则测试、外部 Markdown 打开测试、后台预览测试和 API 冒烟测试。
- 已执行：`npm.cmd run test:ui`，结果通过；UI 测试在离屏窗口中完成帮助面板、主题切换、编辑器输入、数学公式预览、另存为、PDF 导出、打开管理页、搜索、新建文件夹、复制粘贴、打开文档、保存当前文档、删除文档和删除文件夹。
- 已执行：`npm.cmd run build:quick`，结果通过。

### 测试数据清理情况

- 已清理本轮生成的 `.cache\preview-resultraw`、`.cache\preview-harness-test` 和 `.cache\preview-harness-data`，包括预览图、分片截图、HTML、日志和输入副本。
- `test:open-file`、`test:api` 和 `test:ui` 通过后已自动清理各自的临时数据目录。
- 已清理本轮 `build:quick` 生成的 `dist-electron\win-unpacked` 和 `dist-electron\builder-debug.yml`。
- 已保留既有的 `dist-electron\Writing 1.5.0.exe` 和 `dist-electron\Writing 1.5.3.exe`，因为它们不是本轮测试生成的临时数据。
- 当前 `.cache` 下仅保留 `.cache\electron` 和 `.cache\electron-builder` 构建缓存；这些不是本轮截图或临时文档数据，暂未删除。

## 当前 tag：v1.5.3

### 修改文件

- `tools/register-file-association.ps1`
- `tools/unregister-file-association.ps1`
- `package.json`
- `README.md`
- `UNTAGGED_CHANGES.md`

### 修改内容

- 新增当前用户级 Windows 打开方式注册脚本，把打包后的 `dist-electron\win-unpacked\Writing.exe` 注册到 `.md` / `.markdown` 的“打开方式”列表。
- 注册脚本默认只加入“打开方式”，不修改默认打开方式；如需改成默认打开方式，可手动运行 `.\tools\register-file-association.ps1 -SetDefault`。
- 新增反注册脚本，可移除 Writing 写入的当前用户级 Markdown 打开方式注册信息。
- `package.json` 新增 `register:open-with` 和 `unregister:open-with`，方便用 npm 命令执行注册/反注册。
- README 补充 Windows 右键“打开方式”使用说明、注册命令、默认打开方式可选命令和移除注册命令。

### 修改说明

本次修改的原因是用户希望以后在 Windows 文件的“打开方式”里能直接选择项目打包出的 `Writing.exe` 来打开 Markdown 文档。之前虽然已经让 Electron 能接收 `.md` 文件路径，但 Windows 系统并不知道这个 exe 支持 Markdown 文件，所以“打开方式”列表不会稳定出现。现在增加了一个明确的注册入口，写入当前用户 `HKCU:\Software\Classes` 下的应用、ProgId 和 OpenWithProgids 信息，让 Windows 能把 Writing 识别为 `.md` / `.markdown` 的可选打开程序。

本轮实际执行了 `npm.cmd run register:open-with`，已把当前构建路径 `D:\Projects\writing\dist-electron\win-unpacked\Writing.exe` 注册到当前用户的打开方式列表；该操作没有修改 `.md` / `.markdown` 的默认打开方式。如果后续移动 exe 或重新放到其他目录，需要重新运行注册命令刷新路径。

### 测试情况

- 已执行：PowerShell Parser 语法检查 `tools/register-file-association.ps1`，结果通过。
- 已执行：PowerShell Parser 语法检查 `tools/unregister-file-association.ps1`，结果通过。
- 已执行：`node -e "JSON.parse(require('fs').readFileSync('package.json','utf8')); console.log('package json ok')"`，结果通过。
- 已执行：`npm.cmd run test:open-file`，结果通过；确认外部 Markdown 文件路径传给 Electron 后，编辑器能自动加载内容、公式正常渲染、代码中的 `$x$` 不被误当成公式。
- 已执行：`npm.cmd test`，结果通过；包含纯渲染规则测试、外部 Markdown 打开测试、后台预览渲染测试和 API 冒烟测试。
- 已执行：`npm.cmd run build:quick`，结果通过。
- 已执行：`npm.cmd run register:open-with`，结果通过；输出显示已注册 `D:\Projects\writing\dist-electron\win-unpacked\Writing.exe`，并明确没有修改默认打开方式。
- 已执行：读取注册表验证 `HKCU:\Software\Classes\Applications\Writing.exe\shell\open\command`、`HKCU:\Software\Classes\Writing.Markdown\shell\open\command`、`.md\OpenWithProgids` 和 `.markdown\OpenWithProgids`，确认都已指向 `Writing.exe "%1"` 或包含 `Writing.Markdown`。
- 已执行：使用 `@electron/asar` 检查 `dist-electron\win-unpacked\resources\app.asar`，确认包含 `electron\main.js`、`electron\preload.js`、`electron\external-file.js` 和 `writing-editor-app.js`。

### 测试数据清理情况

- 已清理本轮生成的 `.cache\preview-harness-test` 和 `.cache\preview-harness-data`。
- `.cache\api-smoke-test` 和 `.cache\open-file-smoke-test` 在测试通过后已不存在。
- 当前 `.cache` 下仅保留 `.cache\electron` 和 `.cache\electron-builder` 构建缓存；这些不是本轮截图或临时文档测试数据，暂未删除。
- 本轮写入的 Windows 当前用户打开方式注册信息是功能结果，不作为测试数据清理；如需移除，可运行 `npm.cmd run unregister:open-with`。

## 当前 tag：v1.5.3

### 修改文件

- `electron/main.js`
- `electron/preload.js`
- `electron/external-file.js`
- `writing-editor-app.js`
- `tools/open-file-smoke-test.js`
- `package.json`
- `README.md`
- `UNTAGGED_CHANGES.md`

### 修改内容

- 新增桌面版外部 Markdown 文件打开支持：当 Windows 把 `.md` / `.markdown` 文件路径传给 `Writing.exe` 时，Electron 主进程会识别路径并读取文件内容。
- 新增 `electron/external-file.js`，集中处理 Markdown 文件参数识别、扩展名校验、`file://` 路径转换和 UTF-8 文件读取。
- 扩展 preload 桥接：前端可以通过 `WritingDesktop.getLaunchFile()` 获取启动时传入的 Markdown 文件，也可以通过 `WritingDesktop.onExternalFileOpened()` 接收程序已运行时再次打开的 Markdown 文件。
- 编辑器前端新增外部文件加载逻辑：收到外部文件内容后写入左侧编辑区、刷新右侧预览，并记录外部文件名用于 PDF 默认文件名和另存为默认名称。
- 外部文件不会被误当成项目内部已保存文档；“保存当前”仍保持禁用，需要使用“另存为”保存到本地文档库，避免误覆盖用户原始 `.md` 文件。
- Electron 主进程增加单实例处理：程序已经运行时，再用同一个 EXE 打开另一个 Markdown 文件，会聚焦编辑器并把新文件送入现有窗口。
- `package.json` 新增 `test:open-file`，并纳入默认 `npm test`；同时补充 Markdown 文件关联元数据，便于后续安装包/系统打开方式识别。
- README 补充使用 EXE 打开 Markdown 文件的说明和 `test:open-file` 测试入口。

### 修改说明

本次修改的原因是用户反馈 `.md` 文档不能直接通过项目 EXE 打开，只能手动复制内容到编辑器。原来的 Electron 启动逻辑忽略了 Windows 传入的文件路径，前端也没有接收桌面文件内容的桥接。修改后，用户可以右键 Markdown 文件选择“打开方式”并选择打包后的 `Writing.exe`，内容会自动进入编辑器并渲染。为了安全起见，本轮没有实现直接写回原始文件，避免无提示覆盖用户本地文件；如果需要保存，仍走应用内“另存为”流程。

### 测试情况

- 已执行：`node --check .\electron\main.js`，结果通过。
- 已执行：`node --check .\electron\preload.js`，结果通过。
- 已执行：`node --check .\electron\external-file.js`，结果通过。
- 已执行：`node --check .\tools\open-file-smoke-test.js`，结果通过。
- 已执行：`node --check .\writing-editor-app.js`，结果通过。
- 已执行：`node -e "JSON.parse(require('fs').readFileSync('package.json','utf8')); console.log('package.json ok')"`，结果通过。
- 已执行：`npm.cmd run test:open-file`，结果通过；测试模拟外部 Markdown 文件路径传入桌面桥接，确认编辑器内容加载、公式渲染、行内代码保持代码样式，并确认外部文件没有被误当成项目内部已保存文档。
- 已执行：`npm.cmd test`，结果通过；包含纯渲染规则测试、外部 Markdown 打开测试、后台预览渲染测试和 API 冒烟测试。
- 已执行：`npm.cmd run test:ui`，结果通过；UI 测试在离屏窗口中完成帮助面板、主题切换、编辑器输入、数学公式预览、另存为、PDF 导出、打开管理页、搜索、新建文件夹、复制粘贴、打开文档、保存当前文档、删除文档和删除文件夹。
- 已执行：`npm.cmd run build:quick`，结果通过。
- 已执行：使用 `@electron/asar` 检查 `dist-electron\win-unpacked\resources\app.asar`，确认包含 `electron/external-file.js`、`electron/preload.js`、`electron/main.js` 和 `writing-editor-app.js`。
- 已执行：进程检查，未发现残留的 `electron`、`Writing` 或业务 `node` 测试进程；只看到 Codex 自身的 `node_repl` 进程。

### 测试数据清理情况

- 已清理本轮生成的 `.cache/preview-harness-data` 和 `.cache/preview-harness-test`。
- `test:open-file` 通过后已自动清理 `.cache/open-file-smoke-test`。
- `test:api` 和 `test:ui` 通过后已自动清理 `.cache/api-smoke-test`、`.cache/ui-click-smoke-data`、`.cache/ui-click-smoke-artifacts`。
- 当前 `.cache` 下仅保留 `.cache/electron` 和 `.cache/electron-builder` 构建缓存；`dist-electron` 是快速构建输出，未作为测试临时数据删除。

## 当前 tag：v1.5.3

### 修改文件

- `writing-math-rendering.js`
- `tools/rendering-logic-test.js`
- `tools/preview-harness.js`
- `test-fixtures/preview-math-sample.md`
- `package.json`
- `README.md`
- `UNTAGGED_CHANGES.md`

### 修改内容

- 修复渲染规则误伤 Markdown 行内代码的问题：例如 `` `(x^2+1)` `` 和 `` `$x$` `` 现在会保持代码样式，不会被宽松公式规则或 MathJax 接管。
- 修复渲染规则误伤代码块的问题：反引号代码块和波浪线代码块中的公式源码不会再被公式预处理转换。
- 新增波浪线代码围栏兼容处理：渲染前会把行首 `~~~` 围栏归一为当前 Markdown 渲染器支持的反引号围栏，避免 `~~~` 被误解释成删除线语法。
- 修复普通价格文本被美元公式规则误识别的问题：例如 `The price is $5 and the fee is $6 today.` 不会再被当作一整段 `$...$` 数学公式。
- 抽出代码区跳过逻辑，让宽松括号归一化和数学片段保护复用同一套代码区域判断，降低后续维护成本。
- 新增 `tools/rendering-logic-test.js`，专门测试纯渲染规则，不需要启动 Electron，覆盖宽松公式、引用块公式、标准行内公式、行内代码、代码块、价格美元符号、转义美元、URL 和普通文件名等容易出错场景。
- 新增 `npm run test:rendering`，并把默认 `npm test` 调整为先跑纯渲染规则测试，再跑预览渲染测试和 API 冒烟测试。
- 增强预览测试器：检查裸露 TeX 和宽松分隔符泄漏时会忽略 `<pre>` / `<code>` 里的代码内容，避免合法代码示例导致误报。
- 预览回归样本新增“Non-Math Safety Cases”章节，覆盖行内代码、价格文本、代码块源码和代码块外宽松公式。
- README 补充 `test:rendering` 说明，便于以后单独快速检查渲染规则。

### 修改说明

本次修改的原因是继续检查渲染逻辑时发现几个真实边界 bug：行内代码和代码块里的数学样式文本会被公式规则误处理；普通价格文本中的美元符号也会被误当成公式分隔符。修改后，渲染规则会先识别 Markdown 代码区域，在代码区域内不做公式归一化和保护；美元公式也增加了基础判定，避免 `$5 ... $6` 这种普通文本被误识别。新增的纯规则测试可以在启动 Electron 前更快定位这类问题，后续维护渲染逻辑时不用每次都先看整页截图。

本轮过程中，第一次把 `~~~` 代码块直接加入页面级预览样本时，发现当前 Markdown 渲染器会把 `~~~` 解释成删除线相关语法，而不是代码块，导致页面级预览仍出现裸露 `\frac`。随后已补充 `~~~` 围栏归一化支持，并把页面级样本改回波浪线代码块；最终预览测试已经通过。

### 测试情况

- 已执行：`node --check .\writing-math-rendering.js`，结果通过。
- 已执行：`node --check .\tools\preview-harness.js`，结果通过。
- 已执行：`node --check .\tools\rendering-logic-test.js`，结果通过。
- 已执行：`node -e "JSON.parse(require('fs').readFileSync('package.json','utf8')); console.log('package.json ok')"`，结果通过。
- 已执行：`npm.cmd run test:rendering`，结果通过，覆盖 10 个渲染边界用例。
- 第一次执行：`npm.cmd test`，在预览测试阶段失败；原因是页面级样本使用了当时尚未兼容的 `~~~` 代码块；后续已补充 `~~~` 兼容并恢复样本为波浪线代码块。
- 最终执行：`npm.cmd test`，结果通过；预览质量检查为 `requiredTextSnippetCount=25`、`missingTextSnippetCount=0`、`expectedMathSegmentCount=30`、`mathScriptCount=30`、`mathErrorCount=0`、`unresolvedPlaceholderCount=0`、`rawTexCommandCount=0`、`looseDelimiterLeakCount=0`、`mathRedTextCount=0`。
- 已人工查看本轮生成的 5 张高清预览切片，确认公式、标准行内括号、代码/价格安全用例和引用块公式均按预期显示；第 5 张只是页面尾部空白。
- 已执行：`npm.cmd run test:ui`，结果通过；UI 测试在离屏窗口中完成帮助面板、主题切换、编辑器输入、数学公式预览、另存为、PDF 导出、打开管理页、搜索、新建文件夹、复制粘贴、打开文档、保存当前文档、删除文档和删除文件夹。
- 已执行：`npm.cmd run build:quick`，结果通过。
- 已执行：使用 `@electron/asar` 检查 `dist-electron\win-unpacked\resources\app.asar`，确认包含 `writing-math-rendering.js`、编辑器/管理脚本和本地 `vendor` 离线资源。
- 已执行：进程检查，未发现残留的 `electron`、`Writing` 或业务 `node` 测试进程；只看到 Codex 自身的 `node_repl` 进程。

### 测试数据清理情况

- 已清理本轮生成的 `.cache/preview-harness-data` 和 `.cache/preview-harness-test`，包括完整预览图、高清切片、HTML、日志和输入副本。
- `test:api` 和 `test:ui` 通过后已自动清理 `.cache/api-smoke-test`、`.cache/ui-click-smoke-data`、`.cache/ui-click-smoke-artifacts`。
- 当前 `.cache` 下仅保留 `.cache/electron` 和 `.cache/electron-builder` 构建缓存；`dist-electron` 是快速构建输出，未作为测试临时数据删除。

## 当前 tag：v1.5.3

### 修改文件

- `tools/rendering-logic-test.js`
- `UNTAGGED_CHANGES.md`

### 修改内容

- 修复 `relativeRawHtmlImageFromOcrSurvivesSanitizer` 用例断言方式，不再依赖 `<img>` 属性固定顺序或“无额外属性”的整段字符串匹配。
- 改为分别断言 `src`、`width`、`alt` 三个安全属性是否保留，并继续断言危险事件属性已移除。

### 修改说明

本次修改的原因是当前渲染链路会给图片自动注入 `data-source-line` / `data-source-src` 用于定位来源行号，导致旧测试中“完整字符串严格匹配”的断言失效。功能本身没有回归，属于测试断言过于脆弱。修改后，测试改为检查功能语义（保留安全属性、剥离危险属性），避免属性顺序或附加诊断属性变化引发误报。

### 测试情况

- 已执行：`npm.cmd run test:rendering`，结果通过。
- 已执行：`npm.cmd test`，结果通过，包含 `test:rendering`、`test:open-file`、`test:preview`、`test:api`。

### 测试数据清理情况

- 已清理本轮生成的 `.cache\preview-harness-test` 和 `.cache\preview-harness-data`。
- 保留 `.cache\electron` 和 `.cache\electron-builder`，因为它们是构建缓存，不是本轮临时测试输出。
