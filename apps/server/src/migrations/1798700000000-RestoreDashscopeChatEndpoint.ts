/**
 * @file 百炼文本模型端点修正迁移
 * @description 修正此前「统一模型端点」迁移已执行过的库：把主机为 dashscope.aliyuncs.com 且缺少兼容模式前缀的文本模型请求地址补齐为 `{根地址}/compatible-mode/v1`，避免脚本与视频分析请求 404。只改 JSONB 内容，幂等；down 移除追加的前缀。
 */
import { MigrationInterface, QueryRunner } from 'typeorm'
import {
  removeDashscopeChatEndpoint,
  restoreDashscopeChatEndpoint,
} from '@utils/model-settings-payload.util'

const SETTINGS_ID = 'model-settings'

function payloadOf(row: unknown): unknown {
  return typeof row === 'object' && row !== null && 'payload' in row
    ? (row as { payload: unknown }).payload
    : undefined
}

export class RestoreDashscopeChatEndpoint1798700000000 implements MigrationInterface {
  name = 'RestoreDashscopeChatEndpoint1798700000000'

  public async up(queryRunner: QueryRunner): Promise<void> {
    const rows: unknown = await queryRunner.query(
      `SELECT "payload" FROM "app_settings" WHERE "id" = $1`,
      [SETTINGS_ID],
    )
    const fixed = restoreDashscopeChatEndpoint(Array.isArray(rows) ? payloadOf(rows[0]) : undefined)
    if (!fixed) return
    await queryRunner.query(
      `UPDATE "app_settings" SET "payload" = $1::jsonb WHERE "id" = $2`,
      [JSON.stringify(fixed.payload), SETTINGS_ID],
    )
    console.warn(`[migration] 已修正 ${fixed.changed} 个百炼文本模型的请求地址`)
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    const rows: unknown = await queryRunner.query(
      `SELECT "payload" FROM "app_settings" WHERE "id" = $1`,
      [SETTINGS_ID],
    )
    const reverted = removeDashscopeChatEndpoint(
      Array.isArray(rows) ? payloadOf(rows[0]) : undefined,
    )
    if (!reverted) return
    await queryRunner.query(
      `UPDATE "app_settings" SET "payload" = $1::jsonb WHERE "id" = $2`,
      [JSON.stringify(reverted.payload), SETTINGS_ID],
    )
  }
}
