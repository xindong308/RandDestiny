# Tasks

## 1. 素材网格调小并支持横向滚动

- [x] 1.1 在 `apps/web/src/features/video-studio/video-workflow.css` 把 `.product-view-grid` 与 `.reference-image-grid` 的网格规则改为固定 200px 单行流式 + `overflow-x: auto`，保持正方形、圆角、`--kf-gap-sm` 间距；验证方式为角色/参考图格子宽度适中、超出容器宽度时出现横向滚动条
- [x] 1.2 确认图片格与上传占位格仍同尺寸对齐、首帧图与参考图顶部对齐；验证方式为生成视频页两块素材面板格子尺寸一致

## 2. 核对与全量校验

- [x] 2.1 用含多个角色、多张参考图/首帧的真实任务，在 1440 / 1280 / 1024 三档宽度截图核对格子尺寸适中、图片多时横向滚动、交互按钮完整可见
- [x] 2.2 跑通 `pnpm lint`、`pnpm typecheck`、`pnpm test`、`pnpm build`