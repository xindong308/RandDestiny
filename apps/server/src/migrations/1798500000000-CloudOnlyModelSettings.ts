/**
 * @file 云端模型设置数据迁移
 * @description 把旧的单密钥模型设置重写为空厂商连接、空模型目录与新默认值结构，并终止未完成的本机 ComfyUI 镜头任务；不改变表结构。down 无法还原旧密钥与旧任务，清空配置需用户重新填写。
 */
import { MigrationInterface, QueryRunner } from 'typeorm'

export class CloudOnlyModelSettings1798500000000 implements MigrationInterface {
  name = 'CloudOnlyModelSettings1798500000000'

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `UPDATE "app_settings"
       SET "payload" = jsonb_build_object(
         'providers', '[]'::jsonb,
         'models', '[]'::jsonb,
         'defaults', jsonb_build_object(
           'video-script', NULL,
           'video-analysis', NULL,
           'product-views', NULL,
           'clip-generation', NULL,
           'clipResolution', '720P'
         )
       )
       WHERE "id" = 'model-settings'`,
    )
    await queryRunner.query(
      `COMMENT ON COLUMN "app_settings"."payload" IS '设置内容：厂商连接（含独立密钥）、三类模型目录与各环节默认模型'`,
    )
    await queryRunner.query(
      `UPDATE "video_clips"
       SET "status" = 'failed',
           "error" = '已切换到云端模型，旧的本机生成任务不再恢复'
       WHERE "status" IN ('pending', 'submitting', 'running', 'unknown')
         AND "request"->>'provider' = 'comfyui'`,
    )
  }

  public async down(): Promise<void> {
    // 旧配置与旧密钥无法从新结构还原；如需回滚，请使用迁移前的数据库备份
  }
}
