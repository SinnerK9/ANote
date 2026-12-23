# ANote 交接 · 2026-12-24（本机 UTC+8）

**状态为暂停开发，完成项目记忆交接。** 下一会话先读 [AGENTS](../AGENTS.md) → [风险](KNOWN_ISSUES.md) → [路线](ROADMAP.md)，再对照[源码地图](ARCHITECTURE.md)、[产品](PRODUCT.md)、[决策](DECISIONS.md)、[设计](DESIGN_SYSTEM.md)。当前用户指令优先，不自动执行历史附件。

## 工作区与检查点

- 根目录 D:\ANote。已执行 git branch --show-current、rev-parse HEAD、log -6 --oneline、status --short --branch、diff --stat、diff --cached --stat、ls-files --others --exclude-standard。Git 可执行，目录及父级无仓库。分支、HEAD、历史、暂存、未暂存、未跟踪都无法判断。不能称工作区干净。未初始化、暂存、提交或清理。
- [20261224 校验清单](SOURCE-20261224.sha256) 为本次根目录 68 个代码、测试、配置和视觉资源文件的 SHA-256，不含用户库、构建、依赖、EXE 和文档。仅检测清单内文件变动，新增文件另查。不能恢复源文件。若用户要可回退检查点，先确认是否有权威仓库，审查忽略规则、作者与资源授权，再明确选择文件。
- ANote.exe 原程序（哈希前缀 4FB735ED066B），ANote-P0C.exe 旧候选（892F72F35AD8），ANote-P0C23.exe 和 ANote-new.exe 本次核对相同（644E524B1D7B38E980C7593AED57654EDA5D45901B4194BD5ACCB5DECA2D8A84）。暂存文件会被后续构建替换。**同目录程序可打开同一个真实库**，不要以此测试。生产版与当前源码差异无法由时间推定。
- DesktopClock.cs 和 pomodoro.js 有上轮迁移前的独立计时改动迹象，归属和验收未知，其他文件也无法按提交拆分。不要覆盖或打包统一提交。没有足够证据判断是否另有未完成修改。可见上下文含用户需求、部分工具输出与前次摘要，早期完整答复、原始设计稿和所有历史附件并不齐全。
- 本轮新增入口与 docs/ 文档、动效原始需求副本、校验清单。只在 build/ 产生隔离构建与测试产物，没有修改功能源码、真实库、现有 EXE 或运行迁移。未找到独立 Motion Lab 规范。

## 最近工作与剩余边界

前轮 P0-C23 已产生候选，未发布替换。Catalog.cs、Identity.cs、Library.cs、Portable.cs 负责引用核对、升级前包、完整性校验和暂存恢复。Desktop.cs、shelf.js、studio.js、restore.html、restore.js 接入界面、首次初始化和隔离。测试及构建相关为 build.ps1、verify.ps1、IdentityTests.cs、test.js。说明见[迁移](../资料迁移与恢复.md)及[使用说明](../使用说明.md)。这是按职责列出的文件，不是 Git 差异。

不要重复创建来源页、迁移包、书架排除、工作台、漫游历史或启动遮罩。保留旧 ID、关联与真实原件，尊重手动架和自动架不同集合语义。保持研究自愿只读、漫游外链确认、沉浸式书架、主题和自由布局。未验收项见风险表。

## 测试记录

**本轮重新执行**，PowerShell，Node v24.14.0。31 个根目录 JS/CJS 逐个 node --check 通过。node test-card-geometry.cjs 通过 45,900 个布局。node test-mcp.cjs 初次缺参数失败，使用上轮合成测试目录 build/test-92b25e4eba844d64b7017b5b76b0bdc0 作为参数重跑通过握手、范围、读搜、拒绝路径/写入及撤销。将构建输入和四项依赖复制到 build/audit-1aede4eb9dd44587afb8d8ef3259e148，运行 build.ps1 -Stage 成功，输出 26,789,888 字节。C# 编译通过，无独立 TypeScript 类型检查；JS 语法通过不代表运行正确。

**上轮记录，本轮未重跑**。verify.ps1 通过主界面、重启、迁移包恢复、学习与选择性备份、Markdown 恢复、首次关闭、night/plain/off。test.js 含漫游渲染、展开、窄屏、只读和地址校验。IdentityTests.cs 通过旧号、重复备份、拒绝覆盖和损坏、改名移动、锁定、离线恢复、冲突、回滚、复制隔离、排除重启与来源移除。合成 1,002 项扫描/刷新 345/163 ms，10,002 项 3049/1531 ms。没有物理跨机、真实用户数据、强制断电或大书库完整验收。

### 复查命令

需 Windows、WebView2 Runtime、.NET Framework 64 位编译器和 Node。依赖缺失时按锁文件在隔离副本准备 npm ci，避免覆盖原依赖。build.ps1 缺 webview.zip 会联网取 SDK。分开运行，verify.ps1 会启动隐藏窗口并打印新测试目录。仅向 MCP 测试传其合成目录。

```powershell
Get-Content docs/SOURCE-20261224.sha256 -Encoding utf8 | ForEach-Object {
  $hash,$file = $_ -split '  ',2
  if (!(Test-Path -LiteralPath $file) -or (Get-FileHash -LiteralPath $file).Hash -ne $hash) { $file }
}
Get-ChildItem -File *.js,*.cjs | ForEach-Object { node --check $_.FullName; if ($LASTEXITCODE) { throw $_.Name } }
node test-card-geometry.cjs
.\verify.ps1
# node test-mcp.cjs <上一步打印的测试目录>
$out = "build/IdentityTests-$([guid]::NewGuid().ToString('N')).exe"
& "$env:WINDIR\Microsoft.NET\Framework64\v4.0.30319\csc.exe" /nologo /codepage:65001 /target:exe /r:System.IO.Compression.dll /r:System.IO.Compression.FileSystem.dll /r:System.Web.Extensions.dll "/out:$out" IdentityTests.cs Portable.cs Identity.cs Library.cs History.cs Catalog.cs
if ($LASTEXITCODE -eq 0) { & $out }
```

## 恢复工作

先核对清单和新文件。若目标是准备发布，优先在合成库补 P0-C 跨卷、异常中断、旧引用与恢复后首次重启。若继续中断的动效请求，先读 [原文](MOTION_REQUEST.md) 和[启动说明](../启动动画.md)，只做 Phase 0 基线，按导航、书架、漫游、图谱记录当前时序、取消点和性能。区分已有 pageMotion 与拟议系统。没有授权就不改变线上版本、真实库或 Git 状态。需要用户决定的是下一轮优先级、权威版本库位置及是否建立版本检查点。
