/**
 * @file 短剧重构迁移
 * @description 外贸预设转短剧：生成任务用 drama_options（短剧配置）替换 trade_options、新增 characters（剧情角色）；video_product_views 表新增 character_name（角色名称）并把原 (generation_id, view, round) 唯一索引替换为 (generation_id, character_name, round)。kf_workspace 视图按 SELECT * 依赖物理列，改列前先删除、改完后按原定义重建。库为新部署无历史数据，直接替换列；view 列保留并给默认值以兼容实体。
 */
import { MigrationInterface, QueryRunner } from 'typeorm'

const SCOPE = "NULLIF(current_setting('knowframe.workspace_id', true), '')::uuid"

export class VideoDramaRefactor1798100000000 implements MigrationInterface {
  name = 'VideoDramaRefactor1798100000000'

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`DROP VIEW IF EXISTS kf_workspace.video_generations`)
    await queryRunner.query(`ALTER TABLE "video_generations" DROP COLUMN IF EXISTS "trade_options"`)
    await queryRunner.query(`ALTER TABLE "video_generations" ADD "drama_options" jsonb`)
    await queryRunner.query(
      `COMMENT ON COLUMN "video_generations"."drama_options" IS '短剧配置（题材、情绪基调、叙事人称、节奏、核心冲突、结尾引导）；为空表示自由创作'`,
    )
    await queryRunner.query(
      `ALTER TABLE "video_generations" ADD "characters" jsonb NOT NULL DEFAULT '[]'`,
    )
    await queryRunner.query(
      `COMMENT ON COLUMN "video_generations"."characters" IS '剧情角色列表（名称、人设、设定图地址）；设定图确认后作为镜头生成的参考图'`,
    )

    await queryRunner.query(
      `ALTER TABLE "video_product_views" ADD "character_name" varchar(40) NOT NULL DEFAULT ''`,
    )
    await queryRunner.query(
      `COMMENT ON COLUMN "video_product_views"."character_name" IS '角色名称，与生成任务的 characters.name 对应'`,
    )
    await queryRunner.query(
      `ALTER TABLE "video_product_views" ALTER COLUMN "view" SET DEFAULT 'sheet'`,
    )
    await queryRunner.query(`DROP INDEX IF EXISTS "IDX_video_product_views_generation_view_round"`)
    await queryRunner.query(
      `CREATE UNIQUE INDEX "IDX_video_product_views_generation_character_round" ON "video_product_views" ("generation_id", "character_name", "round")`,
    )
    await queryRunner.query(
      `COMMENT ON COLUMN "video_product_views"."view" IS '图片类型：sheet 为设定图（含三视图）；front/side/back 为历史遗留取值，只保留兼容'`,
    )
    await queryRunner.query(`CREATE VIEW kf_workspace.video_generations AS
      SELECT * FROM public.video_generations t
      WHERE t.enterprise_profile_id = ${SCOPE}
      WITH CASCADED CHECK OPTION`)
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`DROP VIEW IF EXISTS kf_workspace.video_generations`)
    await queryRunner.query(
      `DROP INDEX IF EXISTS "IDX_video_product_views_generation_character_round"`,
    )
    await queryRunner.query(
      `CREATE UNIQUE INDEX "IDX_video_product_views_generation_view_round" ON "video_product_views" ("generation_id", "view", "round")`,
    )
    await queryRunner.query(`ALTER TABLE "video_product_views" DROP COLUMN "character_name"`)
    await queryRunner.query(`ALTER TABLE "video_generations" DROP COLUMN "characters"`)
    await queryRunner.query(`ALTER TABLE "video_generations" DROP COLUMN "drama_options"`)
    await queryRunner.query(`ALTER TABLE "video_generations" ADD "trade_options" jsonb`)
    await queryRunner.query(`CREATE VIEW kf_workspace.video_generations AS
      SELECT * FROM public.video_generations t
      WHERE t.enterprise_profile_id = ${SCOPE}
      WITH CASCADED CHECK OPTION`)
  }
}
