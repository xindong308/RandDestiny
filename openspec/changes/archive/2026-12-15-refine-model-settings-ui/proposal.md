# Proposal

## Why

「模型设置」页初版把引擎选择、自定义模型、镜头模型目录拆成三张平铺的灰卡片：自定义模型的启用开关独立于接口字段，页面整体视觉平淡，模型配置的落脚点不清晰。使用者希望把「用哪个模型」这件事直接收敛到页面内的下拉框里完成，并让页面更具辨识度。

## What Changes

- 把模型设置页重构为「模型控制台」：顶部深色概览横幅汇总「全局默认引擎 / 脚本·分析 / 角色设定图 / 镜头模型数」四项实时状态，下方按 01 / 02 / 03 三个编号分区组织。
- 各环节 AI 引擎：全局默认引擎与脚本生成、视频分析、角色设定图三个环节全部通过下拉框逐项配置，并就地展示「当前生效」与来源。
- 自定义大模型接口：运行方式由开关改为下拉框（本地引擎 / 自定义大模型），选择「自定义大模型」后就地展开接口地址、模型名与密钥配置。
- 镜头模型目录：保留表格增删，纳入统一分区视觉。
- 新增作用域样式 `model-settings.css`；不改动数据契约、接口、保存 / 乐观锁 / 测试连接逻辑。

## Capabilities

### Modified Capabilities

- `model-settings`: 仅变更前端展示与交互——引擎与运行方式通过下拉框直接配置、概览横幅实时汇总、分区化的视觉风格；配置来源、回退链、保存语义与接口契约不变。

## Impact

**前端（apps/web）**

- 新增 `features/model-settings/model-settings.css`。
- 修改 `pages/ModelSettingsPage.tsx`、`features/model-settings/components/{ModelSettingsPanel,EngineSettingsCard,CustomModelCard,ClipModelCatalogCard}.tsx`。

**契约 / 后端 / 数据库**

- 无改动，无需迁移。