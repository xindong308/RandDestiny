/**
 * @file 分镜参考图扩展迁移
 * @description video_shot_references 增加 role 列（first_frame 首帧 / reference 参考图），存量「首帧与参考图合一」数据回填为 reference；把 [generation_id, shot_index] 的唯一索引改为普通索引以支持每个镜头多张图（首帧最多 1 张、合计最多 3 张由服务层校验）。
 */
import { MigrationInterface, QueryRunner } from 'typeorm'

export class ExpandShotReferenceImages1798900000000 implements MigrationInterface {
  name = 'ExpandShotReferenceImages1798900000000'

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `ALTER TABLE "video_shot_references" ADD "role" character varying(16) NOT NULL DEFAULT 'reference'`,
    )
    await queryRunner.query(
      `COMMENT ON COLUMN "video_shot_references"."role" IS '角色：first_frame 首帧 / reference 参考图，见 ShotReferenceRole'`,
    )
    await queryRunner.query(
      `UPDATE "video_shot_references" SET "role" = 'reference' WHERE "role" IS NULL`,
    )
    await queryRunner.query(
      `ALTER TABLE "video_shot_references" ALTER COLUMN "role" DROP DEFAULT`,
    )
    await queryRunner.query(`DROP INDEX "IDX_video_shot_references_generation_shot"`)
    await queryRunner.query(
      `CREATE INDEX "IDX_video_shot_references_generation_shot" ON "video_shot_references" ("generation_id", "shot_index")`,
    )
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`DROP INDEX "IDX_video_shot_references_generation_shot"`)
    await queryRunner.query(
      `CREATE UNIQUE INDEX "IDX_video_shot_references_generation_shot" ON "video_shot_references" ("generation_id", "shot_index")`,
    )
    await queryRunner.query(`ALTER TABLE "video_shot_references" DROP COLUMN "role"`)
  }
}