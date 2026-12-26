# 恢复现场

1. 从根目录 [AGENTS](../../AGENTS.md) → [交接](../HANDOFF.md) → 所指主档或 [DEVLOG](../DEVLOG.md) 对应批次。若交接前中断，结合工作区差异核对近期日志或任务进展，找出未完和未测项。无活动项时仅按需看[路线](../ROADMAP.md)相关行。只读恢复，不自动开工。
2. 在根目录运行下列命令。若首条失败，报告仓库缺失，跳过后续 Git 命令，按[基线检查](checks.md)比对已知文件，另查任务涉及的新文件。不能推断改动归属。
```powershell
git rev-parse --show-toplevel
git status --short --branch
git rev-parse --verify HEAD
git log -6 --oneline
git diff --stat
git diff --cached --stat
git ls-files --others --exclude-standard
```
若仓库存在但尚无首次提交，HEAD 和 log 无结果属正常。继续核对暂存与未跟踪，空 diff 不等于工作区干净。若现场与交接不同，记录两次观察，保护外部改动。

3. 按任务核对路线与风险相关行、产品约束、架构段落和决策。界面读设计，数据读恢复说明。从档案定位具体入口、调用者、测试和未完成差异。不要默认加载历史档案。
4. 输出产品定位、当前实现及验证程度、主任务和停止点、不可擅改的取舍、风险及冲突、下一步与必读路径。标出未知项，跳过已完成步骤。仅按本轮授权转入相应流程。
