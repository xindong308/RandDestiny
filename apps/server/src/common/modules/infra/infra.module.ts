/**
 * @file 基础设施模块
 * @description 统一注册配置、TypeORM 数据源、BullMQ 与进程内事件总线；API 进程与 worker 进程共用，保证两边连接配置一致。
 */
import { BullModule } from '@nestjs/bullmq'
import { Global, Module } from '@nestjs/common'
import { ConfigModule, ConfigService } from '@nestjs/config'
import { EventEmitterModule } from '@nestjs/event-emitter'
import { TypeOrmModule } from '@nestjs/typeorm'
import { DataSource } from 'typeorm'
import { configModuleOptions, type Env } from '@configs/env.config'
import { buildOrmOptions } from '@configs/orm.config'
import { DEFAULT_JOB_OPTIONS } from '@configs/queue.config'

type AppConfig = ConfigService<Env, true>

@Global()
@Module({
  imports: [
    ConfigModule.forRoot(configModuleOptions),
    TypeOrmModule.forRootAsync({
      dataSourceFactory: async options => {
        if (!options) throw new Error('缺少数据库连接配置')
        return new DataSource(options)
      },
      inject: [ConfigService],
      useFactory: (config: AppConfig) =>
        buildOrmOptions({
          DB_HOST: config.get('DB_HOST', { infer: true }),
          DB_PORT: config.get('DB_PORT', { infer: true }),
          DB_USERNAME: config.get('DB_USERNAME', { infer: true }),
          DB_PASSWORD: config.get('DB_PASSWORD', { infer: true }),
          DB_DATABASE: config.get('DB_DATABASE', { infer: true }),
          DB_LOGGING: config.get('DB_LOGGING', { infer: true }),
        }),
    }),
    BullModule.forRootAsync({
      inject: [ConfigService],
      useFactory: (config: AppConfig) => ({
        connection: {
          host: config.get('REDIS_HOST', { infer: true }),
          port: config.get('REDIS_PORT', { infer: true }),
          password: config.get('REDIS_PASSWORD', { infer: true }),
          db: config.get('REDIS_DB', { infer: true }),
        },
        defaultJobOptions: DEFAULT_JOB_OPTIONS,
      }),
    }),
    // 领域事件只在进程内传递；跨进程的异步工作一律走队列
    EventEmitterModule.forRoot(),
  ],
})
export class InfraModule {}
