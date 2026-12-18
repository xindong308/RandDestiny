/**
 * @file 分镜参考图实体
 * @description 短剧生成任务下逐镜头分镜参考图（每个镜头一张参考图/首帧，合一）：AI 图像模型按轮次生成或人工上传；同一生成任务与镜头序号唯一（重新生成或上传时覆盖同一条记录），round 为该镜头提交生成时的版本号，用于幂等 jobId 与识别过期的队列任务。整段一次生成（单镜头）不提供分镜参考图。
 */
import {
  Column,
  CreateDateColumn,
  Entity,
  Index,
  JoinColumn,
  ManyToOne,
  PrimaryColumn,
  type Relation,
  UpdateDateColumn,
} from 'typeorm'
import type { ShotReferenceSource, ShotReferenceStatus } from '@knowframe/shared'
import { VideoGenerationEntity } from './video-generation.entity'

@Entity('video_shot_references')
@Index(['generationId', 'shotIndex'], { unique: true })
@Index(['generationId', 'createdAt'])
export class VideoShotReferenceEntity {
  /** 由服务端在入库前生成，图片的存储 key 需要用到它 */
  @PrimaryColumn({ type: 'uuid', comment: '分镜参考图 id' })
  id: string

  @Column({ type: 'uuid', comment: '所属生成任务 id' })
  generationId: string

  @ManyToOne(() => VideoGenerationEntity, { onDelete: 'CASCADE' })
  @JoinColumn()
  generation?: Relation<VideoGenerationEntity>

  @Column({ type: 'int', comment: '镜头序号，与生成任务的 shots 下标对应，0 起' })
  shotIndex: number

  @Column({ type: 'varchar', length: 16, comment: '来源，见 ShotReferenceSource' })
  source: ShotReferenceSource

  @Column({ type: 'varchar', length: 16, comment: '状态，见 ShotReferenceStatus' })
  status: ShotReferenceStatus

  @Column({
    type: 'int',
    nullable: true,
    comment: 'AI 生成时该镜头的产生版本号；人工上传为空',
  })
  round: number | null

  @Column({ type: 'varchar', length: 300, nullable: true, comment: '图片的存储 key' })
  storageKey: string | null

  @Column({ type: 'varchar', length: 32, nullable: true, comment: '图片的 MIME 类型' })
  contentType: string | null

  @Column({ type: 'varchar', length: 64, nullable: true, comment: '图片内容的 sha256' })
  sha256: string | null

  @Column({ type: 'varchar', length: 64, nullable: true, comment: '生成图片的引擎' })
  engine: string | null

  @Column({ type: 'text', nullable: true, comment: '生成失败的原因' })
  error: string | null

  @CreateDateColumn({ type: 'timestamptz', comment: '创建时间' })
  createdAt: Date

  @UpdateDateColumn({ type: 'timestamptz', comment: '更新时间' })
  updatedAt: Date
}