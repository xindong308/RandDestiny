# Design

## Context

`ProductViewsPanel` 每个角色是一个 `Card`，`extra` 里有「上传」按钮，`ProductViewCard` 只展示设定图与来源。角色的人设描述来自生成任务 `generation.characters`（`VideoCharacter.persona`），`set.characters`（`ProductViewCharacter`）只有 `characterName`，需要按角色名从 `generation.characters` 找到对应 `persona`。

## Goals / Non-Goals

**Goals:**

- 每个角色卡提供「形象描述」入口，点击弹窗查看并复制人设描述。
- 无描述时明确提示。

**Non-Goals:**

- 不新增「三视图提示词模板」或后端生成描述，直接展示脚本已产出的 `persona`。
- 不改设定图生成、上传、确认等既有逻辑。

## Decisions

### 1. 角色卡 `extra` 增加「形象描述」按钮

在 `ProductViewsPanel` 的每个角色 Card `extra` 里，与「上传」并排增加一个「形象描述」文字按钮。

- 理由：入口紧邻角色名，语义清晰；不改动 `ProductViewCard` 内部结构。
- 备选：放进 `ProductViewCard` 底部操作区 —— 会与「生成/历史版本/确认」按钮混在一起，且 ProductViewCard 已声明不负责操作。

### 2. 弹窗展示 + 复制

新增一个 `CharacterDescriptionModal`（或直接内联 `Modal`）：状态记录当前查看的角色名，从 `generation.characters.find(c => c.name === characterName)?.persona` 取描述；用 `Modal` 展示，底部「复制」按钮调用剪贴板 API 并给出成功提示。

- 理由：复用 antd Modal，展示 + 复制一步到位。
- 备选：直接在卡片内展开描述 —— 长文本会破坏横向网格布局（上一轮刚改为 200px 紧凑卡片）。

### 3. 复制用剪贴板 API

复制通过 `navigator.clipboard.writeText` 完成，失败时回退为可选中文本（保留 `user-select`）。

- 理由：本地单机浏览器支持剪贴板；回退避免无权限时报错。
- 备选：引入第三方复制库 —— 不必要。

## Risks / Trade-offs

- [persona 可能是短文本，无法满足「完整三视图描述」] → 本次只展示/复制已有 `persona`；若后续需要更完整描述，另起变更由 Agent 生成。
- [剪贴板在非 https 下可能不可用] → 失败时提示用户手动长按复制（弹窗文本保留可选中）。

## Migration Plan

- 纯前端改动，无数据库迁移、无接口变化，`packages/shared` 不变，刷新即生效。
- 回滚：移除按钮与弹窗，改动集中在 `ProductViewsPanel.tsx`。

## Open Questions

无。