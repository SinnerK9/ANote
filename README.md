# ANote

Windows 单人本地读写与学习空间。先看[使用说明](使用说明.md)和[架构地图](docs/ARCHITECTURE.md)。开发前请读 [AGENTS.md](AGENTS.md)。

## 按模块阅读初始版本

用 `git log --reverse --oneline` 查看顺序，用 `git show <提交号>` 阅读单个模块。AN-0009 将同一份源码快照按职责拆开，中间提交可能缺少依赖。请在完整 main 上构建和测试。

|顺序|模块|入口|
|---|---|---|
|1|限定入库范围并锁定前端依赖|[.gitignore](.gitignore)|
|2|理解个人知识空间的产品取舍|[docs/PRODUCT.md](docs/PRODUCT.md)|
|3|保存笔记、阅读记录与附件|[Library.cs](Library.cs)|
|4|管理历史版本和恢复点|[History.cs](History.cs)|
|5|组织知识库配置与备份|[Catalog.cs](Catalog.cs)|
|6|用稳定编号追踪来源和资料移动|[Identity.cs](Identity.cs)|
|7|导出迁移包并在独立库恢复|[Portable.cs](Portable.cs)|
|8|接入桌面计时与番茄钟浮卡|[DesktopClock.cs](DesktopClock.cs)|
|9|接入 Windows 文字识别|[WindowsText.cs](WindowsText.cs)|
|10|从桌面宿主分发 WebView2 消息|[Desktop.cs](Desktop.cs)|
|11|加载应用界面并管理编辑状态|[index.html](index.html)|
|12|组织导航、标签页与分屏工作区|[sidebar.js](sidebar.js)|
|13|编辑 Markdown 与表格|[writing.js](writing.js)|
|14|从阅读器提取跨页引文|[shelf.js](shelf.js)|
|15|设置阅读外观与藏书展示|[library-view.js](library-view.js)|
|16|组织书架成员与排除规则|[stacks.js](stacks.js)|
|17|计算今日卡片布局并验证几何约束|[card-layout.js](card-layout.js)|
|18|切换书房场景和背景|[scenes.css](scenes.css)|
|19|展示今日学习记录与行动入口|[today.js](today.js)|
|20|安排月历、任务和项目|[planner.js](planner.js)|
|21|浏览知识关联与图谱|[connections.js](connections.js)|
|22|沿笔记链接漫游并保留历史|[roam.js](roam.js)|
|23|在工作台管理资料和查看报告|[studio.js](studio.js)|
|24|向 MCP 提供用户选择的只读快照|[research.js](research.js)|
|25|衔接品牌启动与页面动效|[brand.js](brand.js)|
|26|打包桌面程序和运行资源|[build.ps1](build.ps1)|
|27|用合成资料验证应用工作流|[fixtures.cjs](fixtures.cjs)|
|28|归档使用说明与早期设计评审|[使用说明.md](使用说明.md)|
|29|记录开发流程和架构决策|[AGENTS.md](AGENTS.md)|
|30|保留既有任务证据与源码校验清单|[docs/HANDOFF-20261224-before-workflow.md](docs/HANDOFF-20261224-before-workflow.md)|
|31|开发交接与验证边界|[路线](docs/ROADMAP.md)|

## 本地验证

Windows 需要 Node.js、.NET Framework 64 位编译器和 WebView2 Runtime。在新克隆中运行 `npm ci`，再按[检查指南](docs/workflows/checks.md)执行合成库测试。构建使用 `.\build.ps1 -Stage`，首次可能联网获取 SDK。不要在真实库旁试运行候选程序。

本仓库保存源码和运行资源。个人资料、依赖、程序二进制和独立原型留在本机。历史校验清单中的设计对比 HTML 未随仓库分发。
