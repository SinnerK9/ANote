# 源码地图

路径相对项目根。现状以源码为准，详见 [交接](HANDOFF.md)。

## 宿主与资源

- build.ps1 用 .NET Framework 64 位 csc 编译 WinForms x64，WebView2 SDK 1.0.3405.78 来自校验过的 webview.zip。脚本打包 build/bundle.zip、图标和依赖，-Test 额外打包 test.js。package.json 和 package-lock.json 管理 Vditor、pdfjs-dist、foliate-js、GSAP。无 TypeScript 工程。build/、node_modules/ 为生成物和依赖，藏书室原型/ 与根目录设计对比 HTML 供参考。
- Desktop.cs 负责入口、库选择、WebView2 配置、窗口与文件对话框、本地资源域 https://anote.invalid/ 和消息分发。index.html 加载共享全局的脚本。app.js 的 request 通过 chrome.webview.postMessage 发送 id、action 和参数，pending 配对返回值或错误。增加动作要查宿主校验和失败分支。DesktopClock.cs 管理桌面计时窗口，WindowsText.cs 提供 Windows 识别。
- app.js 持有运行期 db 与编辑状态。writing.js、workspace.js、tables.js、quotes.js、connections.js 分担编辑、表格、引用和关联。sidebar.js 管导航，desk-tabs.js 用 type:id 键和 localStorage 的 anote.desk 保存环境，第二视图按原有只读规则。studio.js 用全窗 dialog，共用窗口按钮，Esc 返回原编辑器。roam.js 维护当前漫游历史。图谱、报告与统计还要看 knowledge.js、insights.js、[工作台](../工作台设计与验证.md)。

## 持久化链路

|位置与代码|职责及边界|
|---|---|
|Library.cs · 默认 library/ 或选定父目录下 ANote-Library/|notes.json 的 Data 保存笔记、回收站、阅读字典等。Note 有 folders、links、anchors、relatedNotes、tableLayout。assets/ 存附件与自定义封面。History.cs 管 .history/。Library.Atomic 用临时文件替换，单文件原子写不等于跨存储事务。|
|Catalog.cs、Identity.cs、shelf.js|旧 sources.json 与 roots 兼容。catalog-v1.json 持久化偏好和资料索引。vaultId 经 vault-profiles.json 关联本机 WebView 配置。移动沿用与独立副本分开处理。不能只复制 notes.json。|
|today.js、planner.js、pomodoro.js|IndexedDB anote-study 与学习快照承载日记录和计划等。localStorage 还保存 anote.dashboard、最近访问、外观等。配置目录在本机，知识库目录不包含全部状态。|
|Portable.cs、studio.js、restore.html、restore.js|导出时收集学习和选定偏好，包内独立清单校验。暂存解包后发布到新目录，生成 migration-report.json，新身份、暂停来源、停用原备份。恢复页在新配置初始化数据后再进入正常界面。明文，研究归档不自动共享。|

## 资料与关联

OriginInfo.id 标识来源，ResourceFile.sourceId + relative 定位，path 不序列化。普通新项用 GUID，旧来源首次索引仍可用旧路径 Key 保留历史引用，之后沿用已存 ID。PrepareUpgrade 保存升级前包，legacyReferences、unresolvedLegacy 用于核对，recovered 用于兼容。不要按路径重新生成全部 ID。扫描比较位置、文件标识、大小、时间，符合缓存条件时复用 SHA-256。内容指纹辅助候选，同内容副本分开，冲突待处理。离线或读取失败保留条目。

stacks.js 的 autoMatch 检查 root、relative 前缀和可选扩展名 rule。手动架 exceptions 是选中集合，自动架为（匹配 ∪ added）减 exceptions。成员是资料 ID，但架位置仍有路径字段，迁移需同步核对。hiddenShelves 与删除原件无关。library-view.js、stacks.js 展示书架与封面，shelf.js、pdf-flow.js 管阅读。db.books[id] 的 Reading 保存 page、total、lastRead、marks、stars、review、displayTitle、spine、coverAsset 等。摘录回跳还依赖笔记 links 与定位信息。修改 ID 前查项目、问题、标签、图谱和研究引用。

research.js 与宿主写用户授权的 research.json，anote-mcp.cjs 作为独立 Node 标准输入输出服务，仅 list/search/read 所选快照。撤销不追回已读内容。普通 Markdown 镜像、选择性备份、迁移包范围不同，见[迁移说明](../资料迁移与恢复.md)。视觉入口与动效见[设计规范](DESIGN_SYSTEM.md)。

## 工作台与主题调用链

index.html 先加载 roam.js、connections.js 再加载 studio.js，随后加载 research.js、motion.js，启动另载 GSAP、brand.js、launch.js。build.ps1 显式列资源。studio.js 的 map 和 roam 共用 connections.js，漫游转入 renderRoam，图谱按局部、全局、项目筛选，每组最多 14 个外围节点。roamWeb 由 Desktop.cs 确认外链。library-view.js 从 anote.look 合并 defaultsLook，motionLevel 优先遵循系统减弱动态设置。今日布局另存 anote.dashboard。详见[视觉基线](DESIGN_SYSTEM.md)。

## 藏书室单书动效与阅读

视图选择、筛选和排序由 shelf.js 的 rearrangeBooks 在 showBooks 前后收集一页结果或已挂载书架的可见位置。stacks.js 的 onVisibleRows 等待虚拟架就绪，按架键与资料 ID 配对，同书多架跨视图放弃歧义路径。motion.js 的 flip 保留书架原始变换，depart 短暂复用已移除节点，层设为 inert。列表缩略图由 library-view.js 的 paintJacket 复用自定义封面、缩略图缓存或默认图样，不主动打开原件。

motion.js 的 pageMotion 通过 tokens 和 refreshLevel 同步有效档位，transition 管理过渡，sharedCover、layoutRects 和 flip 处理封面与布局。stacks.js 核对当前书架和资料，由 openBinding、revealPaper 和 closeBinding 衔接翻盖与纸面。springStep 供独立实验使用。tests/motion-lab 不进入 index.html 或构建资源清单。取舍见 [ADR-003](decisions/ADR-003.md)。

从今日返回书架时，app.js 经 shelf.js 的 showBooks 将复用请求传到 stacks.js。show 仍重新筛选、排序，仅当总览有效、架配置及逐书文件引用和展示字段一致时复用。显式刷新仍重建。同架重建按架键与资料 ID 保留待处理单击并恢复焦点。library-view.js 的 applyReadingTheme 在主题和强调色未变时跳过重复写入主题属性，避免重复触发桌面时钟同步。

shelf.js 的 readBook 用 generation 识别过期加载。主动阅读 PDF 时并行准备独立 PDFWorker 和本地文件，关闭、过期或失败时释放资源。缩略图沿用 PDF.js 默认线程。阅读请求不依赖翻盖完成。
