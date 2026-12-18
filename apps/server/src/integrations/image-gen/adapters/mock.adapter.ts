/**
 * @file 图像生成 mock 适配器
 * @description 不调用外部服务：按角色说明与修改意见的哈希生成确定性的纯色三视图占位 PNG，只用于单元测试与显式注入。
 */
import { createHash } from 'crypto'
import { encodeSolidPng } from '@utils/image.util'
import type { EngineInfo } from '../../integration.types'
import type {
  GenerateCharacterSheetInput,
  GenerateCharacterSheetResult,
  GenerateShotReferenceInput,
  GenerateShotReferenceResult,
  ImageGenPort,
} from '../image-gen.port'

function digestOf(text: string): string {
  return createHash('sha256').update(text).digest('hex').slice(0, 8)
}

function solidPng(width: number, height: number, value: string): Buffer {
  const rgb = [0, 2, 4].map(offset => parseInt(value.slice(offset, offset + 2), 16)) as [
    number,
    number,
    number,
  ]
  return encodeSolidPng(width, height, rgb)
}

export class MockImageGenAdapter implements ImageGenPort {
  readonly engine: EngineInfo = { id: 'mock', label: '模拟图像生成（确定性输出）' }

  async generateCharacterSheet(
    input: GenerateCharacterSheetInput,
  ): Promise<GenerateCharacterSheetResult> {
    const digest = digestOf(`${input.productDescription}|${input.note ?? ''}`)
    return {
      image: { bytes: solidPng(192, 64, digest), extension: 'png' },
      engine: this.engine.id,
      durationMs: 0,
    }
  }

  async generateShotReference(
    input: GenerateShotReferenceInput,
  ): Promise<GenerateShotReferenceResult> {
    const digest = digestOf(
      `${input.shotDescription}|${input.stylePrompt ?? ''}|${input.characterSheets.length}|${input.previousReference ? 'prev' : 'none'}`,
    )
    return {
      image: { bytes: solidPng(128, 128, digest), extension: 'png' },
      engine: this.engine.id,
      durationMs: 0,
    }
  }
}