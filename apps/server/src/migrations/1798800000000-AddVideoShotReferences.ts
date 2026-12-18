/**
 * @file 分镜参考图迁移
 * @description 新增分镜参考图表 video_shot_references（同一生成任务与镜头序号唯一，AI 生成带版本号 round 用于幂等与过期任务跳过）；没有为生成任务增加额外列，表格级联删除随生成任务清理。
 */
import { MigrationInterface, QueryRunner } from 'typeorm'

export class AddVideoShotReferences1798800000000 implements MigrationInterface {
  name = 'AddVideoShotReferences1798800000000'

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `CREATE TABLE "video_shot_references" ("id" uuid NOT NULL, "generation_id" uuid NOT NULL, "shot_index" integer NOT NULL, "source" character varying(16) NOT NULL, "status" character varying(16) NOT NULL, "round" integer, "storage_key" character varying(300), "content_type" character varying(32), "sha256" character varying(64), "engine" character varying(64), "error" text, "created_at" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), "updated_at" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(), CONSTRAINT "PK_video_shot_references_id" PRIMARY KEY ("id"))`,
    )
    const comments: Record<string, string> = {
      id: '分镜参考图 id',
      generation_id: '所属生成任务 id',
      shot_index: '镜头序号，与生成任务的 shots 下标对应，0 起',
      source: '来源，见 ShotReferenceSource',
      status: '状态，见 ShotReferenceStatus',
      round: 'AI 生成时该镜头的产生版本号；人工上传为空',
      storage_key: '图片的存储 key',
      content_type: '图片的 MIME 类型',
      sha256: '图片内容的 sha256',
      engine: '生成图片的引擎',
      error: '生成失败的原因',
      created_at: '创建时间',
      updated_at: '更新时间',
    }
    for (const [column, comment] of Object.entries(comments)) {
      await queryRunner.query(
        `COMMENT ON COLUMN "video_shot_references"."${column}" IS '${comment}'`,
      )
    }
    await queryRunner.query(
      `CREATE UNIQUE INDEX "IDX_video_shot_references_generation_shot" ON "video_shot_references" ("generation_id", "shot_index")`,
    )
    await queryRunner.query(
      `CREATE INDEX "IDX_video_shot_references_generation_created" ON "video_shot_references" ("generation_id", "created_at")`,
    )
    await queryRunner.query(
      `ALTER TABLE "video_shot_references" ADD CONSTRAINT "FK_video_shot_references_generation" FOREIGN KEY ("generation_id") REFERENCES "video_generations"("id") ON DELETE CASCADE ON UPDATE NO ACTION`,
    )
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`DROP TABLE "video_shot_references"`)
  }
}