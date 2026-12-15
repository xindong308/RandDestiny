/**
 * @file 移除企业工作空间与被裁模块的表结构
 * @description 平台精简为纯短剧制作：删除 enterprise/intel/knowledge/home（助手、任务动态）模块的全部表，删除各 video 表上的 workspace_id / profile_id / social_video_id / candidate_id / 引用列与相应外键索引，上传成片改按内容哈希全局去重，最后删除 kf_workspace 工作空间视图 schema。本迁移不可逆（降级需要恢复整套多企业视图与数据）。
 */
import { MigrationInterface, QueryRunner } from 'typeorm'

export class RemoveEnterpriseWorkspace1798200000000 implements MigrationInterface {
  name = 'RemoveEnterpriseWorkspace1798200000000'

  public async up(queryRunner: QueryRunner): Promise<void> {
    // 先删工作空间视图 schema（视图依赖后续要删的列），再清被裁模块的表
    await queryRunner.query(`DROP SCHEMA IF EXISTS "kf_workspace" CASCADE`)
    await queryRunner.query(`DROP TABLE IF EXISTS "assistant_messages" CASCADE`)
    await queryRunner.query(`DROP TABLE IF EXISTS "assistant_conversations" CASCADE`)
    await queryRunner.query(`DROP TABLE IF EXISTS "knowledge_versions" CASCADE`)
    await queryRunner.query(`DROP TABLE IF EXISTS "knowledge_entries" CASCADE`)
    await queryRunner.query(`DROP TABLE IF EXISTS "knowledge_candidates" CASCADE`)
    await queryRunner.query(`DROP TABLE IF EXISTS "intel_items" CASCADE`)
    await queryRunner.query(`DROP TABLE IF EXISTS "intel_audience_personas" CASCADE`)
    await queryRunner.query(`DROP TABLE IF EXISTS "intel_social_videos" CASCADE`)
    await queryRunner.query(`DROP TABLE IF EXISTS "intel_collections" CASCADE`)
    await queryRunner.query(`DROP TABLE IF EXISTS "intel_topics" CASCADE`)
    await queryRunner.query(`DROP TABLE IF EXISTS "enterprise_profiles" CASCADE`)
    // video 表上指向企业画像的工作空间外键
    await queryRunner.query(
      `ALTER TABLE "video_generations" DROP CONSTRAINT IF EXISTS "fk_video_generations_workspace"`,
    )
    await queryRunner.query(
      `ALTER TABLE "video_renders" DROP CONSTRAINT IF EXISTS "fk_video_renders_workspace"`,
    )
    await queryRunner.query(
      `ALTER TABLE "video_reference_images" DROP CONSTRAINT IF EXISTS "fk_video_reference_images_workspace"`,
    )
    await queryRunner.query(
      `ALTER TABLE "video_clips" DROP CONSTRAINT IF EXISTS "fk_video_clips_workspace"`,
    )
    await queryRunner.query(
      `ALTER TABLE "video_analyses" DROP CONSTRAINT IF EXISTS "fk_video_analyses_workspace"`,
    )
    await queryRunner.query(
      `ALTER TABLE "video_publications" DROP CONSTRAINT IF EXISTS "fk_video_publications_workspace"`,
    )
    await queryRunner.query(
      `ALTER TABLE "video_ratings" DROP CONSTRAINT IF EXISTS "fk_video_ratings_workspace"`,
    )
    await queryRunner.query(
      `ALTER TABLE "video_product_views" DROP CONSTRAINT IF EXISTS "fk_video_product_views_workspace"`,
    )
    await queryRunner.query(
      `ALTER TABLE "video_publication_snapshots" DROP CONSTRAINT IF EXISTS "fk_video_publication_snapshots_workspace"`,
    )
    await queryRunner.query(
      `ALTER TABLE "video_analyses" DROP CONSTRAINT IF EXISTS "fk_video_analyses_profile"`,
    )
    // 实体列调整带来的索引重建
    await queryRunner.query(`DROP INDEX IF EXISTS "public"."IDX_49b04b8afc9f1511e0a3d5dc07"`)
    await queryRunner.query(`DROP INDEX IF EXISTS "public"."IDX_video_renders_uploaded_sha256"`)
    await queryRunner.query(
      `DROP INDEX IF EXISTS "public"."IDX_video_reference_images_generation_created"`,
    )
    await queryRunner.query(`DROP INDEX IF EXISTS "public"."IDX_4f7062b132dca518c55051018d"`)
    await queryRunner.query(`DROP INDEX IF EXISTS "public"."IDX_e22c1df1cc5f5361b925f5f782"`)
    await queryRunner.query(`DROP INDEX IF EXISTS "public"."IDX_9b53acfe5beacf7f53a4bedaf7"`)
    await queryRunner.query(`DROP INDEX IF EXISTS "public"."IDX_5c13822ee52310087ba1f56fa3"`)
    await queryRunner.query(`DROP INDEX IF EXISTS "public"."IDX_171456e9d503e36f30b784d51b"`)
    await queryRunner.query(
      `DROP INDEX IF EXISTS "public"."IDX_video_product_views_generation_created"`,
    )
    await queryRunner.query(`DROP INDEX IF EXISTS "public"."IDX_f173442d1c51bc573b6abda4db"`)
    await queryRunner.query(
      `DROP INDEX IF EXISTS "public"."IDX_video_product_views_generation_character_round"`,
    )
    await queryRunner.query(`DROP INDEX IF EXISTS "public"."IDX_66a9d202899358394a1e1504ed"`)
    // video_generations：脚本不再引用知识库/画像/爆款规律，也不再绑定企业与行业采集配置
    await queryRunner.query(`ALTER TABLE "video_generations" DROP COLUMN IF EXISTS "citations"`)
    await queryRunner.query(`ALTER TABLE "video_generations" DROP COLUMN IF EXISTS "topic_id"`)
    await queryRunner.query(
      `ALTER TABLE "video_generations" DROP COLUMN IF EXISTS "persona_citation"`,
    )
    await queryRunner.query(
      `ALTER TABLE "video_generations" DROP COLUMN IF EXISTS "trend_citation"`,
    )
    await queryRunner.query(
      `ALTER TABLE "video_generations" DROP COLUMN IF EXISTS "enterprise_profile_id"`,
    )
    // 各 video 表去掉企业归属列
    await queryRunner.query(`ALTER TABLE "video_renders" DROP COLUMN IF EXISTS "workspace_id"`)
    await queryRunner.query(
      `ALTER TABLE "video_reference_images" DROP COLUMN IF EXISTS "workspace_id"`,
    )
    await queryRunner.query(`ALTER TABLE "video_clips" DROP COLUMN IF EXISTS "workspace_id"`)
    await queryRunner.query(`ALTER TABLE "video_publications" DROP COLUMN IF EXISTS "workspace_id"`)
    await queryRunner.query(`ALTER TABLE "video_ratings" DROP COLUMN IF EXISTS "workspace_id"`)
    await queryRunner.query(
      `ALTER TABLE "video_product_views" DROP COLUMN IF EXISTS "workspace_id"`,
    )
    await queryRunner.query(
      `ALTER TABLE "video_publication_snapshots" DROP COLUMN IF EXISTS "workspace_id"`,
    )
    // video_analyses：不再绑定企业画像与爆款内容，也不提交入库候选
    await queryRunner.query(`ALTER TABLE "video_analyses" DROP COLUMN IF EXISTS "candidate_id"`)
    await queryRunner.query(`ALTER TABLE "video_analyses" DROP COLUMN IF EXISTS "social_video_id"`)
    await queryRunner.query(`ALTER TABLE "video_analyses" DROP COLUMN IF EXISTS "reference"`)
    await queryRunner.query(`ALTER TABLE "video_analyses" DROP COLUMN IF EXISTS "profile_id"`)
    // 角色设定图相关列的注释与默认值与实体对齐
    await queryRunner.query(
      `COMMENT ON COLUMN "video_generations"."product_view_ids" IS '当前选用的角色设定图 id（键为角色名称）'`,
    )
    await queryRunner.query(
      `COMMENT ON COLUMN "video_generations"."product_views_confirmed_ids" IS '人工确认时选用的角色设定图 id（键为角色名称）；与当前选用不一致即视为未确认'`,
    )
    await queryRunner.query(
      `COMMENT ON COLUMN "video_generations"."product_views_confirmed_at" IS '角色设定图最近一次人工确认的时间'`,
    )
    await queryRunner.query(
      `COMMENT ON COLUMN "video_generations"."product_view_round" IS '角色设定图版本号：每次生成、上传或切换版本加 1，写入时作为条件防止并发覆盖，生成的 jobId 也用它'`,
    )
    await queryRunner.query(`COMMENT ON COLUMN "video_product_views"."id" IS '设定图版本 id'`)
    await queryRunner.query(
      `ALTER TABLE "video_product_views" ALTER COLUMN "character_name" DROP DEFAULT`,
    )
    await queryRunner.query(
      `COMMENT ON COLUMN "video_product_views"."round" IS 'Agent 生成时生成任务的设定图版本号；人工上传为空'`,
    )
    await queryRunner.query(
      `CREATE UNIQUE INDEX "IDX_video_renders_uploaded_sha256" ON "video_renders" ("sha256") WHERE "source" = 'uploaded'`,
    )
    await queryRunner.query(
      `CREATE INDEX "IDX_9d95c6d7cf793b99067736c15a" ON "video_reference_images" ("generation_id", "created_at") `,
    )
    await queryRunner.query(
      `CREATE INDEX "IDX_bf4e096732e26cd89e54642215" ON "video_product_views" ("generation_id", "created_at") `,
    )
    await queryRunner.query(
      `CREATE UNIQUE INDEX "IDX_9c59c1783b8807f8d4268970e6" ON "video_product_views" ("generation_id", "character_name", "round") `,
    )
    await queryRunner.query(
      `ALTER TABLE "video_reference_images" ADD CONSTRAINT "FK_7c2e75726b84f52a60aecb1f1fd" FOREIGN KEY ("generation_id") REFERENCES "video_generations"("id") ON DELETE CASCADE ON UPDATE NO ACTION`,
    )
    await queryRunner.query(
      `ALTER TABLE "video_product_views" ADD CONSTRAINT "FK_6dcd46ae526df70e4bbf9474705" FOREIGN KEY ("generation_id") REFERENCES "video_generations"("id") ON DELETE CASCADE ON UPDATE NO ACTION`,
    )
  }

  public async down(_queryRunner: QueryRunner): Promise<void> {
    throw new Error('RemoveEnterpriseWorkspace 不可逆：多企业工作空间的视图与数据结构无法自动恢复')
  }
}
