/**
 * @file Agent 能力模块
 * @description 导出云端 OpenAI 兼容文本模型适配器；模型、接口地址与密钥在每次调用时从 MODEL_RUNTIME 读取，模块只装配一次，不固化启动时的配置。
 */
import { Module } from '@nestjs/common'
import { MODEL_RUNTIME, type ModelRuntime } from '../model-runtime.port'
import { AGENT_PORT, type AgentPort } from './agent.port'
import { OpenAiCompatibleAgentAdapter } from './adapters/openai-compatible.adapter'

@Module({
  providers: [
    {
      provide: AGENT_PORT,
      inject: [MODEL_RUNTIME],
      useFactory: (runtime: ModelRuntime): AgentPort => new OpenAiCompatibleAgentAdapter({ runtime }),
    },
  ],
  exports: [AGENT_PORT],
})
export class AgentModule {}
