/**
 * @file 模型设置合并为逐模型端点迁移
 * @description 把 app_settings.payload 里「厂商连接 + 模型目录」的旧结构重写为模型条目自带 API 格式、请求地址与密钥的新结构：模型沿用它所属连接的地址与密钥，按类型与预设推断 API 格式，随后删除 providers；引用缺失连接或连接没有可用地址的模型会被丢弃并清空指向它的默认模型。只改 JSONB 内容，不改表结构。down 仅还原字段形状，无法还原连接分组。
 */
import { MigrationInterface, QueryRunner } from 'typeorm'
import { migrateModelSettingsPayload } from '@utils/model-settings-payload.util'

const SETTINGS_ID = 'model-settings'
const PAYLOAD_COMMENT = '设置内容：逐模型条目（含各自密钥）与各环节默认模型'

export class UnifyModelEndpoints1798600000000 implements MigrationInterface {
  name = 'UnifyModelEndpoints1798600000000'

  public async up(queryRunner: QueryRunner): Promise<void> {
    const rows: unknown = await queryRunner.query(
      `SELECT "payload" FROM "app_settings" WHERE "id" = $1`,
      [SETTINGS_ID],
    )
    const row = Array.isArray(rows) ? rows[0] : undefined
    const migrated =
      typeof row === 'object' && row !== null && 'payload' in row
        ? migrateModelSettingsPayload((row as { payload: unknown }).payload)
        : null
    if (!migrated) {
      await this.commentOnColumn(queryRunner)
      return
    }
    await queryRunner.query(
      `UPDATE "app_settings" SET "payload" = $1::jsonb WHERE "id" = $2`,
      [JSON.stringify(migrated.payload), SETTINGS_ID],
    )
    if (migrated.dropped > 0)
      console.warn(
        `[migration] 有 ${migrated.dropped} 个模型引用的厂商连接不存在或缺少地址，已丢弃并清空对应默认模型`,
      )
    await this.commentOnColumn(queryRunner)
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    console.warn(
      '[migration] 回滚会丢弃逐模型端点与密钥，且无法还原原来的厂商连接分组；如需回滚请使用迁移前的数据库备份',
    )
    const rows: unknown = await queryRunner.query(
      `SELECT "payload" FROM "app_settings" WHERE "id" = $1`,
      [SETTINGS_ID],
    )
    const row = Array.isArray(rows) ? rows[0] : undefined
    if (typeof row === 'object' && row !== null && 'payload' in row) {
      const payload = (row as { payload: unknown }).payload
      const record = typeof payload === 'object' && payload !== null ? payload : {}
      const source = record as { models?: unknown; defaults?: unknown }
      const models = Array.isArray(source.models)
        ? source.models.flatMap(model => {
            if (typeof model !== 'object' || model === null) return []
            const {
              apiFormat: _format,
              endpoint: _endpoint,
              endpointMode: _mode,
              apiKey: _key,
              ...rest
            } = model as Record<string, unknown>
            return [rest]
          })
        : []
      await queryRunner.query(
        `UPDATE "app_settings" SET "payload" = $1::jsonb WHERE "id" = $2`,
        [JSON.stringify({ providers: [], models, defaults: source.defaults }), SETTINGS_ID],
      )
    }
    // 连接分组与逐模型密钥无法从新结构还原；如需回滚请使用迁移前的数据库备份
    await queryRunner.query(
      `COMMENT ON COLUMN "app_settings"."payload" IS '设置内容：厂商连接（含独立密钥）、三类模型目录与各环节默认模型'`,
    )
  }

  private async commentOnColumn(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`COMMENT ON COLUMN "app_settings"."payload" IS '${PAYLOAD_COMMENT}'`)
  }
}
