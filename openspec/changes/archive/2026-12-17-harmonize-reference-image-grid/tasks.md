# Tasks

## 1. 统一素材网格

- [x] 1.1 在 `apps/web/src/features/video-studio/video-workflow.css` 新增公共素材网格 class（沿用 `repeat(auto-fill, minmax(260px, 1fr))` 与 `--kf-gap-sm`），供参考图与角色设定图复用；验证方式为 `.product-view-grid` 与新增 class 的网格规则一致
- [x] 1.2 把 `ReferenceImageTile` 的格子从固定 `maxWidth: 156` 改为 `width: 100%` + `aspect-ratio: 1/1` + `object-fit: contain`，`UploadTile` 同步使用同尺寸与圆角；验证方式为图片格与上传占位格同宽高、圆角一致
- [x] 1.3 把 `ReferenceImagesPanel` 的 `Row/Col` 与 `REFERENCE_COL` 换成上述 CSS grid，首帧图作为网格首项，参考图与上传占位格依次排列；验证方式为组件不再引用 antd 栅格 `Col` 或 `REFERENCE_COL`

## 2. 首帧语义与对齐

- [x] 2.1 给首帧格加「首帧」区分标记，并把「替换 / 删除」操作统一到格子下方单行、与参考图「删除」对齐；验证方式为首帧格与参考图格顶部对齐、操作行同高
- [x] 2.2 确认生成视频页（卡片）与补充素材弹窗（embedded）都复用同一 `ImageEditor`，两处网格形态一致；验证方式为两处打开后网格规则一致

## 3. 核对与全量校验

- [x] 3.1 用「脚本已生成」的真实任务，在 1440 / 1280 / 1024 三档宽度截图核对参考图、首帧图与角色设定图网格一致，首帧图不留大片空白、占位格对齐
- [x] 3.2 跑通 `pnpm lint`、`pnpm typecheck`、`pnpm test`、`pnpm build`