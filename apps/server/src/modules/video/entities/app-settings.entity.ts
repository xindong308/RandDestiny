/**
 * @file 应用设置实体
 * @description 单行 JSONB 配置表：模型设置与自定义模型的密钥同存一行，version 承担乐观锁；表结构只通过迁移创建，不开启 synchronize。
 */
import { Column, Entity, PrimaryColumn, UpdateDateColumn } from 'typeorm'
import type { ModelSettings } from '@knowframe/shared'

/** 行内保存的内容：可对外展示的模型设置与仅后端使用的密钥 */
export interface AppSettingsPayload extends ModelSettings {
  /** 自定义大模型的 API key 明文；未配置为 null，读取接口只回传掩码 */
  apiKey: string | null
}

@Entity('app_settings')
export class AppSettingsEntity {
  @PrimaryColumn({
    type: 'varchar',
    length: 64,
    comment: '设置标识：模型设置固定为 model-settings',
  })
  id: string

  @Column({
    type: 'jsonb',
    comment: '设置内容：各环节引擎、自定义大模型（含密钥）与镜头模型目录',
  })
  payload: AppSettingsPayload

  @Column({ type: 'int', default: 0, comment: '乐观锁版本号，每次保存加 1；0 表示仍是初始配置' })
  version: number

  @UpdateDateColumn({ type: 'timestamptz', comment: '最近保存时间' })
  updatedAt: Date
}
