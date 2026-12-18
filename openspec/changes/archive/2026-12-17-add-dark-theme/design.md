# Design

## Context

- 前端是 React 19 + Ant Design 6，主题目前由 `apps/web/src/app/App.tsx` 里的单个 `ThemeConfig` 定义；Ant Design 6 默认输出 CSS 变量，组件里已经出现 `var(--ant-color-fill-quaternary)` 这类写法，说明 CSS 侧可以直接消费组件库变量。
- 硬编码色值集中在 5 个文件：`app/App.tsx`（主题令牌本身）、`styles/global.css`（37 处）、`features/model-settings/model-settings.css`（25 处）、`features/video-studio/video-workflow.css`（20 处）、`features/video-analysis/video-analysis.css`（2 处），另有 4 个组件内联色值。
- 角色设定图卡片当前用 Ant Design 的 `Row/Col`（`xs=24 md=12 xl=8`）分栏。卡片位于「生成视频」页左右两栏布局的左栏，栏宽约 480px 时 `md=12` 仍生效，每张卡片只有约 230px，标题与按钮被挤到截断，这是截图里「角色…」「生成中…／历史版…」重叠的直接原因。
- 参考规格见 `specs/web-theme/spec.md` 与 `specs/video-product-views/spec.md`；动机见 `proposal.md`。

## Goals / Non-Goals

**Goals:**

- 一套主题定义同时驱动深浅两套配色，页面样式与组件样式不再持有具体色值。
- 默认暗色、可切回浅色、选择在本机保留，刷新与首屏都不闪白。
- 暗色下的关键文字、边框、状态色达到规格中的对比度基线，并且这一基线可被自动化测试验证。
- 角色设定图卡片随可用宽度自适应，任何宽度下标题与操作都完整可见。

**Non-Goals:**

- 不跟随操作系统自动切换（使用者已选定「默认暗色 + 手动切换」）。
- 不重做页面信息架构与导航，除角色设定图卡片外不改其它页面的布局。
- 不引入新的 UI 组件库、CSS 框架或主题编辑器；不提供导出/打印用的第三套配色。

## Decisions

### 1. 用 Ant Design 主题算法切深浅，而不是自己写两套 CSS

暗色用 `theme.darkAlgorithm` 作为基础算法，再覆盖令牌；浅色保留现有 `defaultAlgorithm` 与本轮已确定的令牌值。

- 理由：界面几乎全部由 Ant Design 组件构成（表格、表单、弹层、消息提示），只有让算法参与才能一次覆盖这些组件的内部状态色（悬浮、禁用、选中）。
- 备选：仅靠 `data-theme` + CSS 变量换肤 —— Ant Design 组件的内联 token 不会跟随，会出现深色页面里的白色表格。
- 备选：引入 Tailwind/其它设计系统 —— 需要重写全部页面，与「只改表现」的范围冲突。

### 2. 页面样式改为消费 Ant Design 的 CSS 变量，另加少量 `--kf-*` 语义变量

- 字体色、边框、分割线、填充用 `var(--ant-color-text)`、`var(--ant-color-border-secondary)`、`var(--ant-color-fill-quaternary)` 等；画布光晕、侧栏渐变这类没有现成 token 的装饰用 `--kf-*`，深浅两套取值定义在 `global.css` 的 `:root` 与 `:root[data-theme='dark']`。
- 理由：组件库变量随算法自动变化，页面样式不必知道当前是深色还是浅色；`--kf-*` 只承载装饰，数量控制在 6–8 个。
- 备选：全部自建变量 —— 需要手工同步 40+ 个语义色，容易与组件库脱节。

### 3. 主题模式状态由纯函数 + 一个小 hook 管理

新增 `apps/web/src/lib/theme-mode.ts`（纯函数：默认值、解析存储值、序列化、应用到 `<html>`）与 `useThemeMode` hook；`ConfigProvider` 的 `algorithm` 与 `AppHeader` 的切换按钮都由它驱动。

- 理由：读取与写入是最容易被测的部分（纯函数 + 单测），组件只负责渲染与调用。
- 存储键固定为 `kf-theme`，取值 `dark` / `light`；读不到或值非法时按暗色处理，与规格「默认暗色」一致。

### 4. 首屏不闪白：`index.html` 内联最小脚本

在 `index.html` 的 `<head>` 里用一段内联脚本读取 `localStorage['kf-theme']` 并设置 `document.documentElement.dataset.theme` 与 `style.colorScheme`，同时把 `<body>` 的初始底色写成深色。

- 理由：ESM 入口要等 JS 包下载解析后才执行，靠 `main.tsx` 设置会先绘制一帧浅色。
- 代价：读取逻辑在两处（内联脚本与 `theme-mode.ts`）并存。用同一存储键、同一「非 `light` 即暗色」的规则，并在两处注释中互相指向，避免分叉。

### 5. 暗色对比度用可计算的测试守住

新增 `apps/web/src/lib/color-contrast.ts`（WCAG 相对亮度与对比度比值，纯函数），配单测对调色板中的关键配对断言：正文/画布、次要文字/卡片、暗色下的控件边框/卡片与/画布、四种状态色文字/各自底色。阈值取规格里的 4.5:1 与 3:1。

- 理由：对比度是本次最容易回归的地方，靠肉眼看截图无法在每次改动后复现。
- 取舍：3:1 只约束可交互控件的边框（输入框、下拉、按钮），不约束卡片与表格的静态分割线 —— 后者要到 3:1 会变成很重的描边，反而破坏层次；规格已按此收窄表述。
- 备选：只靠截图人工检查 —— 无回归保护。

### 6. 角色卡片改用 CSS Grid 自适应，不再用 Row/Col 断点

卡片容器换成 `display: grid; grid-template-columns: repeat(auto-fill, minmax(260px, 1fr))`；标题用 `Typography.Text` 的 `ellipsis` + `Tooltip`；操作区 `Flex wrap` 并留 `row-gap`。

- 理由：`Row/Col` 的断点看的是视口宽度，而卡片宽度取决于父级分栏，这正是当前挤压的根因；`auto-fill` 看的是容器宽度。
- 备选：CSS Container Queries —— 语义更好，但在 Ant Design 的 `Col` 结构里仍要改结构，收益与 `auto-fill` 相同。
- 备选：加断点从 `md=12` 改成 `md=24` —— 在宽屏会浪费空间，且窗口缩放时仍然错位。

### 7. 图标化的切换入口放在顶栏右侧

`AppHeader` 在快速跳转按钮左侧加一个图标按钮（暗色显示太阳、浅色显示月亮），`aria-label` 说明将切换到哪种模式，不使用下拉菜单。

- 理由：单用户本机使用，只有两个模式，下拉是多余的一层交互。

## Risks / Trade-offs

- [Ant Design 深色算法会重算派生色，覆盖顺序写错则部分组件仍是浅色] → 令牌覆盖统一写在 `darkAlgorithm` 之后，并在暗色下逐个页面实测表格、弹层、消息、空状态。
- [139 处硬编码色值可能漏改，漏掉的地方在暗色下会露出白块] → 把「样式与组件中不再有背景/文字/边框类硬编码色值」列为独立任务，用检索收尾并逐文件核对。
- [内联首屏脚本与 TS 侧读取规则分叉] → 固定同一个存储键与同一套「非 light 即暗色」规则，两处注释互相指向。
- [图片与视频在深色底上边界消失] → 媒体容器统一加 1px 边框与浅色底，避免纯黑区域与页面背景融在一起。
- [模型设置页的深色概览横幅在暗色主题下失去层次] → 暗色下改用同色系更亮的一档并加描边，而不是直接复用浅色下的深蓝渐变。
- [自动化只覆盖对比度与纯函数，视觉细节仍需人眼确认] → 实现完成后按页面清单逐页实测一遍（短剧工作室三个标签页、生成视频、视频剪辑、视频分析、模型设置）。

## Migration Plan

- 纯前端改动，无数据库迁移、无接口变更；`packages/shared` 不变。
- 上线方式：随本机应用一起更新，首次打开即为暗色；偏好浅色的使用者点一次切换即可，选择立即生效并保留。
- 回滚：恢复 `App.tsx` 的主题定义与 `index.html` 的内联脚本，`--kf-*` 变量与页面样式的改动可独立保留（它们同时服务浅色）。

## Open Questions

无。
