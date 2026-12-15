/**
 * @file 角色设定图实体
 * @description 短剧生成任务下角色的设定图版本（一张图内画出角色正面、侧面、背面，保证跨镜头人物一致）：Agent 按轮次生成或人工上传；同一生成任务、角色与轮次唯一，保证队列重试不会重复登记。历史遗留的 view 列保留兼容（旧三视图数据），新数据固定为 sheet 且以 characterName 区分角色。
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
import type { ProductViewSource, ProductViewStatus } from '@knowframe/shared'
import { VideoGenerationEntity } from './video-generation.entity'

@Entity('video_product_views')
@Index(['generationId', 'characterName', 'round'], { unique: true })
@Index(['generationId', 'createdAt'])
export class VideoProductViewEntity {
  /** 由服务端在入库前生成，图片的存储 key 需要用到它 */
  @PrimaryColumn({ type: 'uuid', comment: '设定图版本 id' })
  id: string

  @Column({ type: 'uuid', comment: '所属生成任务 id' })
  generationId: string

  @ManyToOne(() => VideoGenerationEntity, { onDelete: 'CASCADE' })
  @JoinColumn()
  generation?: Relation<VideoGenerationEntity>

  @Column({ type: 'varchar', length: 40, comment: '角色名称，与生成任务的 characters.name 对应' })
  characterName: string

  @Column({
    type: 'varchar',
    length: 8,
    default: 'sheet',
    comment: '图片类型：sheet 为设定图（含三视图）；front/side/back 为历史遗留取值，只保留兼容',
  })
  view: string

  @Column({ type: 'varchar', length: 16, comment: '来源，见 ProductViewSource' })
  source: ProductViewSource

  @Column({
    type: 'int',
    nullable: true,
    comment: 'Agent 生成时生成任务的设定图版本号；人工上传为空',
  })
  round: number | null

  @Column({ type: 'varchar', length: 16, comment: '状态，见 ProductViewStatus' })
  status: ProductViewStatus

  @Column({ type: 'varchar', length: 300, nullable: true, comment: '图片的存储 key' })
  storageKey: string | null

  @Column({ type: 'varchar', length: 32, nullable: true, comment: '图片的 MIME 类型' })
  contentType: string | null

  @Column({ type: 'varchar', length: 64, nullable: true, comment: '图片内容的 sha256' })
  sha256: string | null

  @Column({ type: 'text', nullable: true, comment: '生成时附带的修改意见' })
  note: string | null

  @Column({ type: 'varchar', length: 64, nullable: true, comment: '生成图片的 Agent 引擎' })
  engine: string | null

  @Column({ type: 'text', nullable: true, comment: '生成失败的原因' })
  error: string | null

  @CreateDateColumn({ type: 'timestamptz', comment: '创建时间' })
  createdAt: Date

  @UpdateDateColumn({ type: 'timestamptz', comment: '更新时间' })
  updatedAt: Date
}
