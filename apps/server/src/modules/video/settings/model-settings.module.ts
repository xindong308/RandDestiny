/**
 * @file 模型设置模块
 * @description 注册模型设置的仓储、运行时解析、业务服务与接口。以 @Global() 提供，业务模块与接入层（Agent、图像、视频）都通过 MODEL_RUNTIME 符号获得运行时配置；接入层只依赖 @integrations/model-runtime.port，不反向依赖本模块。
 */
import { Global, Module } from '@nestjs/common'
import { TypeOrmModule } from '@nestjs/typeorm'
import { MODEL_RUNTIME } from '@integrations/model-runtime.port'
import { AppSettingsEntity } from '../entities/app-settings.entity'
import { ModelRuntimeConfig } from './model-runtime-config.service'
import { ModelSettingsController } from './model-settings.controller'
import { ModelSettingsRepository } from './model-settings.repository'
import { ModelSettingsService } from './model-settings.service'

@Global()
@Module({
  imports: [TypeOrmModule.forFeature([AppSettingsEntity])],
  controllers: [ModelSettingsController],
  providers: [
    ModelSettingsRepository,
    ModelRuntimeConfig,
    ModelSettingsService,
    { provide: MODEL_RUNTIME, useExisting: ModelRuntimeConfig },
  ],
  exports: [ModelSettingsRepository, ModelRuntimeConfig, ModelSettingsService, MODEL_RUNTIME],
})
export class ModelSettingsModule {}
