/**
 * @file 模型设置表
 * @description 新增单行配置表 app_settings：固定主键存放模型设置与自定义模型密钥，version 承担乐观锁、updated_at 记录保存时间。只建表，不读环境变量（初始值由服务首次读取时播种）；生成迁移时 TypeORM 另外给出的两条既有外键删除语句与本次改动无关，已剔除。down 只删表。
 */
import { MigrationInterface, QueryRunner } from 'typeorm'

export class ModelSettings1798400000000 implements MigrationInterface {
  name = 'ModelSettings1798400000000'

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `CREATE TABLE "app_settings" ("id" character varying(64) NOT NULL, "payload" jsonb NOT NULL, "version" integer NOT NULL DEFAULT '0', "updated_at" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), CONSTRAINT "PK_app_settings" PRIMARY KEY ("id"))`,
    )
    await queryRunner.query(
      `COMMENT ON COLUMN "app_settings"."id" IS '设置标识：模型设置固定为 model-settings'`,
    )
    await queryRunner.query(
      `COMMENT ON COLUMN "app_settings"."payload" IS '设置内容：各环节引擎、自定义大模型（含密钥）与镜头模型目录'`,
    )
    await queryRunner.query(
      `COMMENT ON COLUMN "app_settings"."version" IS '乐观锁版本号，每次保存加 1；0 表示仍是初始配置'`,
    )
    await queryRunner.query(`COMMENT ON COLUMN "app_settings"."updated_at" IS '最近保存时间'`)
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`DROP TABLE "app_settings"`)
  }
}
