/**
 * @file 应用设置实体
 * @description 单行 JSONB 配置表：模型设置（每个模型条目带自己的 API key）与各环节默认模型同存一行，version 承担乐观锁；表结构只通过迁移创建，不开启 synchronize。
 */
import { Column, Entity, PrimaryColumn, UpdateDateColumn } from 'typeorm'
import type { ModelCatalogEntry, ModelDefaults } from '@knowframe/shared'

/** 行内保存的模型条目：对外结构加服务端专用的 API key */
export type AppSettingsModel = ModelCatalogEntry & {
  /** 该条目自己的 API key 明文；未配置为 null，读取接口只回传掩码 */
  apiKey: string | null
}

/** 行内保存的内容：模型条目（含逐模型密钥）与各环节默认模型 */
export interface AppSettingsPayload {
  models: AppSettingsModel[]
  defaults: ModelDefaults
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
    comment: '设置内容：逐模型条目（含各自密钥）与各环节默认模型',
  })
  payload: AppSettingsPayload

  @Column({ type: 'int', default: 0, comment: '乐观锁版本号，每次保存加 1；0 表示仍是初始配置' })
  version: number

  @UpdateDateColumn({ type: 'timestamptz', comment: '最近保存时间' })
  updatedAt: Date
}
