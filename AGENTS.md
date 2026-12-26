# ANote 开发入口

Windows 单人、本地优先的读写与学习空间。长期知识关联和可恢复性优先于速度，速度优先于装饰。使用中文沟通。Git 提交信息使用简明英语，保留任务编号。

1. 先读[交接](docs/HANDOFF.md)及其主任务，按[恢复](docs/workflows/resume.md)核对 Git、源码和测试。按需查[路线](docs/ROADMAP.md)和[风险](docs/KNOWN_ISSUES.md)相关行。记录冲突证据，本轮用户范围优先，路线不授予开发权限。
2. 按任务读 [产品](docs/PRODUCT.md)、[决策](docs/DECISIONS.md)、[架构](docs/ARCHITECTURE.md)。先找现有入口并复用，保留用户和其他开发者的修改。界面任务先读 [设计](docs/DESIGN_SYSTEM.md)，沿用主题、可选字体、键盘和减弱动效。勿擅自推翻已确认取舍。
3. 根目录为 WinForms / WebView2 宿主、原生 JS/CSS 和资源。扩展既有职责模块，核对 index.html 顺序、build.ps1 资源白名单和桥接两端。不要引入无关框架或重写。
4. 仅在合成库测试。禁止扫描未授权目录、改动外部原件、扩大 AI 共享、将真实库或凭据放入版本库。资料 ID 与路径分离，离线保留记录，操作书架不删除资料。真实不可逆升级前取得确认且验证可恢复备份。先读 [恢复说明](资料迁移与恢复.md)。
5. 每个原子任务按[测试与验证](docs/workflows/testing.md)约定风险、证据与验收，按影响选[检查命令](docs/workflows/checks.md)。体验与产品取舍由用户验收，缺必测证据不关闭。完整回归在根目录用 PowerShell 运行 `node test-card-geometry.cjs`、`.\verify.ps1`。后者启动测试版并产生独立库。构建用 `.\build.ps1 -Stage`，会重写暂存 EXE，先检查用途。勿直接运行无参数构建覆盖主程序。不要并行写 build/bundle.zip。
6. 自动按[分级规则](docs/workflows/README.md)选择流程。低风险局部修改默认 [L1 Quick](docs/workflows/quick.md)，常规独立功能用 L2 Standard 短档，重大架构、数据、安全或产品设计变化用 L3 Major 完整流程。越界即停下扩展，说明原因并重评。明显风险、范围不清或不可逆时先说明并取得必要确认。
7. 按事实变化增量同步。L1 只简记到所属任务或 [DEVLOG](docs/DEVLOG.md)，L2/L3 一号一档，一次一个主任务。阶段结束、切换任务或换会话前统一[收尾](docs/workflows/checkpoint.md)。禁止复制私人数据、破坏性清理、混入未知改动或未经授权提交。
