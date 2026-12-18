# Tasks

## 1. 素材区改为纵向排列

- [x] 1.1 在 `apps/web/src/features/video-studio/video-workflow.css` 把 `.video-sheet-grid` 从双列共用选择器中拆出，单独定义为 `grid-template-columns: minmax(0, 1fr)`，并移除 1199px 断点里对它改单列的媒体查询；验证方式为生成视频页「角色设定图」在上、「参考图与首帧」在下、各自占满整行
- [x] 1.2 确认 `.video-brief-grid` / `.video-script-grid` / `.video-edit-grid` 仍保持双列不受影响；验证方式为这些网格所在页面布局不变

## 2. 核对与全量校验

- [x] 2.1 用「脚本已生成」的真实任务，在 1440 / 1280 / 1024 三档宽度截图核对生成视频页两块素材面板纵向排列、无横向溢出、交互按钮完整可见
- [x] 2.2 跑通 `pnpm lint`、`pnpm typecheck`、`pnpm test`、`pnpm build`