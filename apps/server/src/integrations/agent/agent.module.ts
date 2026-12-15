/**
 * @file Agent 能力模块
 * @description 根据 AGENT_PROVIDER 选择适配器种类（mock 或 Mastra），再包一层按能力分派的组合适配器：脚本与视频分析在启用自定义大模型时走 OpenAI 兼容接口，其余能力与未启用时都走选定的适配器。每项能力的执行引擎与自定义模型配置在调用时从运行时模型配置读取，模块只装配一次，不固化启动时的引擎快照。
 */
import { Module } from '@nestjs/common'
import { ConfigService } from '@nestjs/config'
import type { Env } from '@configs/env.config'
import {
  AGENT_MODEL_RUNTIME,
  AGENT_PORT,
  type AgentModelRuntime,
  type AgentPort,
} from './agent.port'
import { CompositeAgentAdapter } from './adapters/composite.adapter'
import { MastraAgentAdapter } from './adapters/mastra.adapter'
import { MockAgentAdapter } from './adapters/mock.adapter'

/** 按 AGENT_PROVIDER 选出原有的适配器；自定义模型的分派在组合适配器里完成 */
function createDelegate(config: ConfigService<Env, true>, runtime: AgentModelRuntime): AgentPort {
  const provider = config.get('AGENT_PROVIDER', { infer: true })
  switch (provider) {
    case 'mock':
      return new MockAgentAdapter()
    case 'mastra': {
      const apiUrl = config.get('MASTRA_API_URL', { infer: true })
      if (!apiUrl) throw new Error('AGENT_PROVIDER=mastra 时必须配置 MASTRA_API_URL')
      return new MastraAgentAdapter({
        apiUrl,
        apiKey: config.get('MASTRA_API_KEY', { infer: true }),
        workflows: {
          agy: config.get('MASTRA_AGY_WORKFLOW_ID', { infer: true }),
          codex: config.get('MASTRA_CODEX_WORKFLOW_ID', { infer: true }),
        },
        runtime,
        requestTimeoutMs: config.get('MASTRA_REQUEST_TIMEOUT_MS', { infer: true }),
        pollIntervalMs: config.get('MASTRA_POLL_INTERVAL_MS', { infer: true }),
      })
    }
  }
}

@Module({
  providers: [
    {
      provide: AGENT_PORT,
      inject: [ConfigService, AGENT_MODEL_RUNTIME],
      useFactory: (config: ConfigService<Env, true>, runtime: AgentModelRuntime): AgentPort =>
        new CompositeAgentAdapter({ delegate: createDelegate(config, runtime), runtime }),
    },
  ],
  exports: [AGENT_PORT],
})
export class AgentModule {}
