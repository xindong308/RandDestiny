# Tasks

## 1. 主题基础设施

- [x] 1.1 新增 `apps/web/src/lib/theme-mode.ts`：默认值、从 `kf-theme` 读取并解析、写入、把模式应用到 `<html data-theme>` 与 `color-scheme`；用单测覆盖「无值→暗色」「light→浅色」「非法值→暗色」「写入后可读回」，`pnpm --filter @knowframe/web test` 通过
- [x] 1.2 在 `apps/web/index.html` 的 `<head>` 内联最小脚本，在首次绘制前设置主题与原生配色方案，并把 `body` 初始底色设为深色；验证方式为暗色下刷新页面首屏即为深色、不出现白闪
- [x] 1.3 新增 `useThemeMode` hook，并在 `AppHeader` 增加暗色/浅色切换按钮（图标 + `aria-label` + `aria-pressed`，可键盘触发）；验证方式为点击后界面立即换色、刷新后保持、切换时当前页签与表单内容不丢

## 2. 两套主题令牌与配色基线

- [x] 2.1 在 `apps/web/src/app/theme-light.ts` 与 `theme-dark.ts` 中分别定义两套令牌（暗色以 `theme.darkAlgorithm` 为底再覆盖），`App.tsx` 按当前模式选择；验证方式为两套模式下表格、表单、弹层、消息提示都无浅色残留
- [x] 2.2 在 `global.css` 用 `--kf-*` 承载装饰色（画布光晕、侧栏渐变、卡片阴影、焦点环等），深浅取值分别写在 `:root` 与 `:root[data-theme='dark']`，页面样式改为引用变量；验证方式为切换主题时侧栏、画布与卡片层次同步变化
- [x] 2.3 新增 `apps/web/src/lib/color-contrast.ts`（WCAG 相对亮度与对比度比值）并写单测，断言正文/画布 ≥ 4.5、次要文字/卡片 ≥ 4.5、边框/画布 ≥ 3、四种状态色文字/各自底色 ≥ 4.5；`pnpm --filter @knowframe/web test` 通过

## 3. 页面样式去除硬编码色值

- [x] 3.1 改写 `styles/global.css` 中的背景、文字、边框、分割线、悬浮与选中态颜色为 `var(--ant-*)` 或 `--kf-*`；验证方式为暗色下工作台外框、页签、表格与空状态无浅色块
- [x] 3.2 改写 `features/model-settings/model-settings.css`，并为暗色调整概览横幅层次（改用同色系更亮一档加描边）；验证方式为模型设置页在两种模式下横幅、分区卡与保存条都清晰
- [x] 3.3 改写 `features/video-studio/video-workflow.css` 与 `features/video-analysis/video-analysis.css` 中的色值；验证方式为步骤条、提交栏、字幕 cue 与左侧记录列表在暗色下可读
- [x] 3.4 清理组件内联色值：`VideoPlayer`、`EditPreview`、`DramaModeFields`、`generation-status.ts`、`ProductViewCard`；验证方式为暗色下视频/图片区域有可见边界、状态标签文字可读
- [x] 3.5 收尾检索 `apps/web/src` 中的 `#rrggbb` 与 `rgba(`，除主题定义文件与 Logo SVG 外不应再有背景/文字/边框类硬编码色值，并逐条核对剩余命中

## 4. 角色设定图卡片排版

- [x] 4.1 `ProductViewsPanel` 的角色卡片容器由 `Row/Col` 改为 CSS Grid `repeat(auto-fill, minmax(260px, 1fr))`；验证方式为与参考图并排时卡片自动减少每行列数
- [x] 4.2 卡片标题改为可省略并带完整名称提示，操作按钮区允许换行并留行间距；验证方式为长角色名与生成中状态都不重叠、不裁切
- [x] 4.3 在面板并排、单栏与窄屏三档宽度下实测角色设定图面板，标题与「生成 / 历史版本 / 已确认」完整可见

## 5. 逐页实测与说明同步

- [x] 5.1 暗色下逐页实测短剧工作室三个标签页、生成视频、视频剪辑、视频分析、模型设置，确认表格、弹层、空状态、图片与视频边界、生成中与失败状态都正常
- [x] 5.2 在 `README.md` 的前端章节说明主题默认值与切换入口，以及选择保存在本机 `kf-theme`；验证方式为文档描述与实际界面一致

## 6. 全量校验

- [x] 6.1 跑通 `pnpm lint`、`pnpm typecheck`、`pnpm test`、`pnpm build`

## Workflow follow-up

- 归档前确认 `openspec validate --specs` 全部通过。
- 归档时把主题规格同步进 `README.md` 前端章节。
