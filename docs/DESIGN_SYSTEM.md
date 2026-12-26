# 视觉与交互基线

这里区分源码默认值与设计意图。项目仍有分散的样式常数，尚无覆盖全部页面的统一令牌库。

## 实际入口

- index.html 的样式顺序、style.css 基础规则、workspace.css 窗口与编辑器。优先复用 --chrome、--ink、--green、--tint、--line、--muted 和 --face；--green 是既有强调色变量名，不限定实际主题。检查浅色、夜间、独立读写主题和图片背景。旧硬编码色不应成为新增规范。
- library-view.js 的 defaultsLook 初始为 light、serif、17px、行高 1.9、段距 14、行宽 720。应用偏好可覆盖。标题与正文有层级，长中文、英文、混排都要能读。workspace.css 初值 --top 41px、--pane 234px，实际按页面适配。窗口按钮有足够点击区，注意拖动区冲突和关闭警示。
- today.js、scenes.css、vista.css、card-layout.js、card-geometry.js 维护今日。几何 tokens 是间距 20、安全边距 18、吸附步长 8 CSS 像素，仅适用该布局。详见[仪表盘布局](../仪表盘布局.md)。保留中心留白、主题场景、个人位置与尺寸。悬停自然抬升。固定标题，任务和最近笔记只滚列表，避免整卡统一 overflow。
- stacks.css、shelf.css、library-view.css 保留木板、书脊、材质、展开、封面和视线中心。技术信息进详情，低频管理进更多菜单。紧凑轻列表、可折叠左栏和右键替代常驻操作。studio.css 根据任务分配空间，图谱优先画布，漫游优先阅读。键盘焦点可见，Esc 有退路，破坏性操作明确确认。

## 动效现状与边界

[启动动画](../启动动画.md)对应 brand.js、launch.js、launch.css。launchBrand 隔离图形和字标，launchTiming 管时序，GSAP 控制遮罩交接，共享背景，避免普通切页重复启动。motion.js 的 pageMotion 观察已完成的导航，按组取消 Web Animations，避免等待动画才执行业务。library-view.js 的 motionLevel 结合系统减弱动态设置与 full / soft / off。侧栏、书架、卡片反馈仍各有实现。

[Motion 原始任务](MOTION_REQUEST.md)记录最初设想。以[AN-0007](tasks/AN-0007.md#phase-0-总体验收)为准，Phase 0 审计待验收，Motion Lab 和共享元素引擎尚未实施。保持对象身份与空间连续性，操作反馈只反映真实结果。阅读与编辑保持安静，动画不得延迟、触发或撤销业务操作。禁止虚构关联、先播成功再执行、用持续循环或全量三维对象堆出效果。

## 历史证据

旧会话中出现“方案 B · 纸间光影”的提案文字，不能由名称推断某张资源已获验收。保留可选场景、字体、留白与自由布局。见[主题档案](tasks/AN-0006.md)和[动效档案](tasks/AN-0007.md)。
