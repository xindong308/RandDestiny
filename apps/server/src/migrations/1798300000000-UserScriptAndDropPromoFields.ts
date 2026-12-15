/**
 * @file 用户自备剧本与去推广字段
 * @description 生成任务新增 user_script 列（用户自备剧本，有值时脚本步骤只拆分镜）；移除面向投放的 placement / market / content_style 三列，平台与市场改为发布登记时填写。降级按原默认值回填，不丢历史数据。
 */
import { MigrationInterface, QueryRunner } from 'typeorm'

export class UserScriptAndDropPromoFields1798300000000 implements MigrationInterface {
  name = 'UserScriptAndDropPromoFields1798300000000'

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(`ALTER TABLE "video_generations" ADD "user_script" text`)
    await queryRunner.query(
      `COMMENT ON COLUMN "video_generations"."user_script" IS '用户自备的剧本文本；有值时脚本步骤只按剧本拆分镜，不自行创作剧情'`,
    )
    await queryRunner.query(`ALTER TABLE "video_generations" DROP COLUMN "placement"`)
    await queryRunner.query(`ALTER TABLE "video_generations" DROP COLUMN "market"`)
    await queryRunner.query(`ALTER TABLE "video_generations" DROP COLUMN "content_style"`)
    await queryRunner.query(
      `COMMENT ON COLUMN "video_generations"."creative_basis" IS '创作依据：开场钩子模式与创作思路'`,
    )
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `COMMENT ON COLUMN "video_generations"."creative_basis" IS '创作依据：开场钩子模式、创作思路与参考资料编号'`,
    )
    // 历史任务统一回填为抖音信息流，保证 NOT NULL 列可加回
    await queryRunner.query(
      `ALTER TABLE "video_generations" ADD "content_style" character varying(60)`,
    )
    await queryRunner.query(
      `ALTER TABLE "video_generations" ADD "market" character varying(16) NOT NULL DEFAULT 'global'`,
    )
    await queryRunner.query(
      `ALTER TABLE "video_generations" ADD "placement" character varying(32) NOT NULL DEFAULT 'douyin-feed'`,
    )
    await queryRunner.query(`ALTER TABLE "video_generations" ALTER COLUMN "market" DROP DEFAULT`)
    await queryRunner.query(`ALTER TABLE "video_generations" ALTER COLUMN "placement" DROP DEFAULT`)
    await queryRunner.query(`ALTER TABLE "video_generations" DROP COLUMN "user_script"`)
  }
}
